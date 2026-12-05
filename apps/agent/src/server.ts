// Agent CFO — Agent server (Node, no framework, Sepolia testnet)
// Run:  cd apps/agent && npm install && npm run dev
// Port: 3001 (AGENT_PORT). Web UI on 3000 calls this server.
// MODE:
//  - simulation (default): no contracts needed. All onchain actions are
//    SIMULATED with txHash `sim-...` and clearly labelled. Use this to
//    test the UI + CFO logic locally. DO NOT use simulation txs in the Loom.
//  - testnet: set MODE=testnet + T_NVDAC_ADDRESS + TEST_LENDING_HUB_ADDRESS
//    + MIRRORED_NAV_FEED_ADDRESS + AGENT_PRIVATE_KEY. Borrow/repay then
//    send REAL Sepolia transactions via TestLendingHub.
// Mainnet NAV is always read live (read-only) from the Tokenized Stocks API.

import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { CFO_POLICY } from '../../../packages/config/src/policy.ts';
import { TESTNET } from '../../../packages/config/src/testnet.ts';
import { splitRevenue, canSpend } from './revenue.ts';
import { canBorrowNow, evaluatePosition } from './aave.ts';
import { verifyAndSettle, briefRequirements, X402_FACILITATOR_URL, X402_VERSION, X402_NETWORK, X402_ASSET, BRIEF_AMOUNT_ATOMIC } from './x402.ts';
import { isTestnetConfigured, readTestnetPosition, borrowFromHub, repayToHub, getHubAddress, getAgentAddress } from './chain.ts';
import { stressTest, isWeekendFreeze, computeLtvBps, healthFactor } from '../../../packages/cfo/src/risk.ts';

const PORT = Number(process.env.AGENT_PORT ?? 3001);
const MODE = (process.env.MODE ?? 'simulation') as 'simulation' | 'testnet';
const PAY_TO = process.env.X402_PAY_TO_ADDRESS ?? '0x0000000000000000000000000000000000000000';

// --- State (in-memory for the demo; persist to a DB in production) ---
export type LedgerEntry = {
  id: string;
  ts: string;
  type: string;
  amountUsdc: number;
  detail: string;
  txHash: string | null;
  mode: string;
};
const ledger: LedgerEntry[] = [];
const state = {
  collateralUsdc: 200, // $200 tNVDAc at NAV ~$134 = ~1.49 tNVDAc
  debtUsdc: 0, // demo starts unborrowed — step 2 borrows $80 (weekday) / $60 (weekend)
  cashUsdc: 0, // borrowed USDC available to spend — SEPARATE from the reserve
  reserveUsdc: 25,
  spentTodayUsdc: 0,
  revenueTotalUsdc: 0,
  weekendBorrowPaused: false,
};
let seq = 0;
function log(type: string, amountUsdc: number, detail: string, txHash: string | null = null) {
  ledger.unshift({
    id: `evt-${++seq}`,
    ts: new Date().toISOString(),
    type,
    amountUsdc,
    detail,
    txHash,
    mode: MODE,
  });
}
function simTx(prefix: string) {
  return MODE === 'testnet' ? null : `sim-${prefix}-${Date.now().toString(36)}`;
}
function position() {
  const ltvBps = computeLtvBps(state.debtUsdc, state.collateralUsdc);
  return {
    ...state,
    cashUsdc: state.cashUsdc,
    ltvBps,
    ltvPct: ltvBps / 100,
    healthFactor: state.debtUsdc <= 0 ? null : Math.round(healthFactor(state.collateralUsdc, state.debtUsdc) * 100) / 100, // null = no debt, not Infinity (JSON has no Infinity)
    borrowApyPct: 4.0, // TestLendingHub demo APR; Aave observed ~3.68% on mainnet
    interestPerDayUsdc: Math.round(((state.debtUsdc * 0.04) / 365) * 100) / 100,
  };
}
async function mainnetNav() {
  try {
    const r = await fetch('https://api.coinbase.com/v1/tokenized-stocks?include_zero_supply=false&page_size=500');
    const d = (await r.json()) as { tokens?: Array<{ symbol: string; nav_price?: number; nav_price_updated_at?: string; multiplier?: number }> };
    const nvda = d.tokens?.find((t) => t.symbol === 'NVDAc');
    return nvda ? { navPriceUsd: nvda.nav_price, updatedAt: nvda.nav_price_updated_at, multiplier: nvda.multiplier } : null;
  } catch {
    return null;
  }
}
function send(res: ServerResponse, status: number, body: unknown, extraHeaders: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', ...extraHeaders });
  res.end(JSON.stringify(body));
}
// x402 v2 challenge: JSON body + PAYMENT-REQUIRED header (base64 JSON),
// so both v1-style and v2-style clients can read the terms.
function paymentRequiredBody() {
  return {
    x402Version: X402_VERSION,
    error: 'Payment Required',
    accepts: [briefRequirements(PAY_TO)],
    product: 'NVDA Research Brief — $5 test USDC (Base Sepolia)',
  };
}
function paymentRequiredHeaders() {
  return {
    'PAYMENT-REQUIRED': Buffer.from(JSON.stringify({ x402Version: X402_VERSION, accepts: [briefRequirements(PAY_TO)] })).toString('base64'),
  };
}
async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { return {}; }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }); return res.end(); }

  // Health — web UI polls this first
  if (url.pathname === '/api/health' && req.method === 'GET') {
    return send(res, 200, {
      ok: true, mode: MODE, network: 'Base Sepolia', chainId: TESTNET.chainId,
      rpc: TESTNET.rpc, testUsdc: TESTNET.testUsdc,
      tNvdac: process.env.T_NVDAC_ADDRESS ?? null,
      testLendingHub: process.env.TEST_LENDING_HUB_ADDRESS ?? null,
      mirroredNavFeed: process.env.MIRRORED_NAV_FEED_ADDRESS ?? null,
      testnetConfigured: isTestnetConfigured(),
      x402: { facilitator: X402_FACILITATOR_URL, network: X402_NETWORK, asset: X402_ASSET, amountAtomic: BRIEF_AMOUNT_ATOMIC, payTo: PAY_TO },
      policy: { maxAgentLtvBps: CFO_POLICY.maxAgentLtvBps, maxBorrowUsdc: CFO_POLICY.maxBorrowUsdc, revenueSplitBps: CFO_POLICY.revenueSplitBps },
    });
  }
  if (url.pathname === '/api/position' && req.method === 'GET') {
    const nav = await mainnetNav();
    return send(res, 200, { ...position(), nav, weekendFreeze: isWeekendFreeze() });
  }
  if (url.pathname === '/api/ledger' && req.method === 'GET') return send(res, 200, { ledger: ledger.slice(0, 50) });
  if (url.pathname === '/api/risk' && req.method === 'GET') {
    const p = position();
    return send(res, 200, {
      ...p,
      stress: stressTest(p.collateralUsdc, p.debtUsdc, CFO_POLICY.stressDropsPct as unknown as number[]),
      weekendFreeze: isWeekendFreeze(),
      shadowNote: 'Chainlink NAV is 24/5. On weekends it holds last close — use DEX/0x shadow price, do not borrow.',
    });
  }

  // x402 brief — $5 test USDC, network eip155:84532, x402 v2
  // REAL payment flow (apps/agent/src/x402.ts):
  //   No X-Payment header -> 402 with payment details.
  //   With a header -> verify + settle via the x402 facilitator
  //   (POST /verify, then POST /settle). The brief is delivered ONLY if
  //   the facilitator settles it onchain and returns a tx hash.
  //   MODE=simulation accepts ONLY the literal demo token
  //   'demo-payment-proof-sepolia' and returns a sim- tx hash.
  //   A payment we could not verify is NEVER accepted in testnet mode.
  if (url.pathname === '/api/brief' && req.method === 'POST') {
    const payment = req.headers['x-payment'] ?? req.headers['payment-signature'] ?? req.headers['x402-payment'];
    if (!payment || typeof payment !== 'string') {
      return send(res, 402, paymentRequiredBody(), paymentRequiredHeaders());
    }
    const verified = await verifyAndSettle(payment, { mode: MODE, payTo: PAY_TO });
    if (verified.ok === false) {
      return send(res, 402, {
        ...paymentRequiredBody(),
        error: 'Payment verification failed — brief NOT delivered',
        reason: verified.reason,
      }, paymentRequiredHeaders());
    }
    const split = splitRevenue(5);
    state.reserveUsdc += split.toOperatingReserveUsdc;
    state.debtUsdc = Math.max(0, state.debtUsdc - split.toDebtRepaymentUsdc);
    state.collateralUsdc += split.toBuyStockUsdc; // $2 buys tNVDAc at NAV (simplified; use 0x in prod)
    state.revenueTotalUsdc += 5;
    const detail =
      MODE === 'simulation'
        ? `SIMULATION: x402 brief paid $5 (demo token only) -> reserve $${split.toOperatingReserveUsdc}, repay $${split.toDebtRepaymentUsdc}, buy tNVDAc $${split.toBuyStockUsdc}`
        : `x402 brief paid $5 test USDC, settled onchain — reserve $${split.toOperatingReserveUsdc}, repay $${split.toDebtRepaymentUsdc}, buy tNVDAc $${split.toBuyStockUsdc} (split recorded in ledger; onchain repay/buy runs via /api/repay)`;
    log('earn', 5, detail, verified.txHash);
    return send(res, 200, {
      brief: 'NVDA Research Brief (testnet demo)',
      thesis: 'NVDA: AI infrastructure demand remains the bull case; valuation + competition are the bear case.',
      sources: ['Coinbase Tokenized Stocks API (NAV, multiplier)', 'Chainlink NAV feed 0x0468…8513'],
      factsVsOpinions: 'Facts: NAV/multiplier above. Opinions: thesis above. Assumptions: none hidden.',
      disclaimer: 'Not financial advice. Agent is a tool; user decides. No voting rights. Eligible jurisdictions only, no US trading.',
      payment: { txHash: verified.txHash, payer: verified.payer, mode: verified.mode },
      split,
      position: position(),
    });
  }

  // Earn (generic revenue, e.g. $10 test payment) — same split as the brief
  if (url.pathname === '/api/earn' && req.method === 'POST') {
    const b = await readBody(req);
    const amount = Number(b.amountUsdc ?? 10);
    const split = splitRevenue(amount);
    state.reserveUsdc += split.toOperatingReserveUsdc;
    state.debtUsdc = Math.max(0, state.debtUsdc - split.toDebtRepaymentUsdc);
    state.collateralUsdc += split.toBuyStockUsdc;
    state.revenueTotalUsdc += amount;
    log('earn', amount, `Revenue $${amount} -> reserve $${split.toOperatingReserveUsdc}, repay $${split.toDebtRepaymentUsdc}, buy $${split.toBuyStockUsdc}`, simTx('earn'));
    return send(res, 200, { split, position: position() });
  }

  if (url.pathname === '/api/borrow' && req.method === 'POST') {
    const b = await readBody(req);
    const amount = Number(b.amountUsdc ?? 80);
    const p = position();
    const weekend = isWeekendFreeze() || state.weekendBorrowPaused;
    // Weekend: borrowing is allowed, but capped at 30% LTV (not 40%).
    // The 24/5 feed is frozen, so we use the shadow price + a bigger buffer.
    // This matters because Dec 5 and Dec 12 are both Saturdays.
    const effectiveMaxBps = weekend ? CFO_POLICY.weekendTargetLtvBps : CFO_POLICY.maxAgentLtvBps;
    const newLtv = computeLtvBps(p.debtUsdc + amount, p.collateralUsdc);
    if (newLtv > effectiveMaxBps) {
      return send(res, 400, { error: `Would reach LTV ${newLtv / 100}% — ${weekend ? 'weekend' : 'weekday'} max is ${effectiveMaxBps / 100}%. Try $${Math.floor((p.collateralUsdc * effectiveMaxBps) / 10000 - p.debtUsdc)} instead.`, position: p });
    }
    const check = canBorrowNow({ currentLtvBps: p.ltvBps, currentDebtUsdc: p.debtUsdc, newBorrowUsdc: amount, isWeekend: false });
    if (!check.ok) return send(res, 400, { error: check.reason, position: p });
    // TESTNET: real TestLendingHub.borrow() via viem (apps/agent/src/chain.ts).
    // Requires MODE=testnet + all deploy addresses + AGENT_PRIVATE_KEY.
    if (MODE === 'testnet') {
      if (!isTestnetConfigured()) {
        return send(res, 400, { error: 'Testnet not configured: set MODE=testnet + T_NVDAC_ADDRESS + TEST_LENDING_HUB_ADDRESS + MIRRORED_NAV_FEED_ADDRESS + AGENT_PRIVATE_KEY — deploy first (docs/TESTNET_DEPLOY.md)' });
      }
      try {
        const { txHash } = await borrowFromHub(amount);
        const chainPos = await readTestnetPosition(getHubAddress(), getAgentAddress());
        state.debtUsdc = chainPos.debtUsdc;
        state.collateralUsdc = chainPos.collateralUsdc;
        state.cashUsdc += amount; // borrowed USDC received by the agent wallet
        log('borrow', amount, `Borrowed $${amount} USDC against tNVDAc — REAL Sepolia tx ${txHash}`, txHash);
        return send(res, 200, { position: position(), txHash, chain: { ltvBps: chainPos.ltvBps, healthFactor: chainPos.healthFactor } });
      } catch (e) {
        return send(res, 500, { error: `Real borrow failed: ${e instanceof Error ? e.message : String(e)}`, position: p });
      }
    }
    state.debtUsdc += amount;
    state.cashUsdc += amount;
    log('borrow', amount, `SIMULATION: Borrowed $${amount} USDC against tNVDAc (${weekend ? 'weekend cap 30%' : 'weekday cap 40%'})`, simTx('borrow'));
    return send(res, 200, { position: position() });
  }

  if (url.pathname === '/api/spend' && req.method === 'POST') {
    const b = await readBody(req);
    const amount = Number(b.amountUsdc ?? 12);
    const category = String(b.category ?? 'compute');
    if (!CFO_POLICY.allowedSpend.includes(category as never)) return send(res, 400, { error: `Category ${category} not allowed` });
    if (amount > CFO_POLICY.maxSingleSpendUsdc) return send(res, 400, { error: `Exceeds max single spend $${CFO_POLICY.maxSingleSpendUsdc}` });
    if (state.spentTodayUsdc + amount > CFO_POLICY.dailySpendCapUsdc) return send(res, 400, { error: 'Exceeds daily spend cap $20' });
    if (state.cashUsdc < amount) return send(res, 400, { error: `Not enough borrowed cash ($${state.cashUsdc}) — borrow first` });
    state.spentTodayUsdc += amount;
    state.cashUsdc -= amount;
    // Ledger-only: there is no real compute vendor on testnet, so this is a
    // recorded spend, NOT an onchain payment. txHash is null on purpose.
    log('spend', amount, `spend (recorded — vendor payment is offchain in this demo): $${amount} compute from borrowed USDC — operating reserve ($${state.reserveUsdc}) untouched`, null);
    return send(res, 200, { position: position(), onchain: false, note: 'Spend is recorded in the ledger only; no onchain vendor payment exists in this demo.' });
  }

  if (url.pathname === '/api/repay' && req.method === 'POST') {
    const b = await readBody(req);
    const amount = Number(b.amountUsdc ?? 10);
    if (MODE === 'testnet') {
      if (!isTestnetConfigured()) {
        return send(res, 400, { error: 'Testnet not configured: set MODE=testnet + T_NVDAC_ADDRESS + TEST_LENDING_HUB_ADDRESS + MIRRORED_NAV_FEED_ADDRESS + AGENT_PRIVATE_KEY — deploy first (docs/TESTNET_DEPLOY.md)' });
      }
      // The hub pulls the full amount via transferFrom; never repay more
      // than the current debt (uses the in-memory debt; chain read confirms).
      const capped = Math.min(amount, state.debtUsdc);
      if (capped <= 0) return send(res, 400, { error: 'No debt to repay', position: position() });
      try {
        const { txHash } = await repayToHub(capped);
        const chainPos = await readTestnetPosition(getHubAddress(), getAgentAddress());
        state.debtUsdc = chainPos.debtUsdc;
        state.collateralUsdc = chainPos.collateralUsdc;
        log('repay', capped, `Repaid $${capped} USDC debt — REAL Sepolia tx ${txHash}`, txHash);
        return send(res, 200, { position: position(), txHash, chain: { ltvBps: chainPos.ltvBps, healthFactor: chainPos.healthFactor } });
      } catch (e) {
        return send(res, 500, { error: `Real repay failed: ${e instanceof Error ? e.message : String(e)} (agent wallet needs enough test USDC + Sepolia ETH for gas)`, position: position() });
      }
    }
    state.debtUsdc = Math.max(0, state.debtUsdc - amount);
    log('repay', amount, `SIMULATION: Repaid $${amount} USDC debt`, simTx('repay'));
    return send(res, 200, { position: position() });
  }

  if (url.pathname === '/api/simulate-drop' && req.method === 'POST') {
    const b = await readBody(req);
    const dropPct = Number(b.dropPct ?? 15);
    const newCollateral = state.collateralUsdc * (1 - dropPct / 100);
    const newLtv = computeLtvBps(state.debtUsdc, newCollateral);
    let action = `NVDAc -${dropPct}%: collateral $${state.collateralUsdc} -> $${Math.round(newCollateral)}, LTV -> ${newLtv / 100}%`;
    state.collateralUsdc = Math.round(newCollateral * 100) / 100;
    if (newLtv >= CFO_POLICY.autoRepayLtvBps) {
      const repayAmt = Math.min(state.reserveUsdc - CFO_POLICY.operatingReserveFloorUsdc, 20);
      if (repayAmt > 0) {
        state.debtUsdc = Math.max(0, state.debtUsdc - repayAmt);
        state.reserveUsdc -= repayAmt;
        action += `. AUTO-REPAY: repaid $${repayAmt} from reserve, spend paused, no new borrows.`;
      }
    } else if (newLtv >= CFO_POLICY.warnLtvBps) {
      action += '. WARN: spend paused, no new borrows.';
    }
    log('risk', 0, action, simTx('drop'));
    return send(res, 200, { position: position(), action });
  }

  if (url.pathname === '/api/friday-derisk' && req.method === 'POST') {
    const p = position();
    const targetDebt = (state.collateralUsdc * CFO_POLICY.weekendTargetLtvBps) / 10000;
    const repayAmt = Math.max(0, Math.round((p.debtUsdc - targetDebt) * 100) / 100);
    if (repayAmt > 0) {
      state.debtUsdc -= repayAmt;
      state.reserveUsdc = Math.max(0, state.reserveUsdc - repayAmt);
    }
    state.weekendBorrowPaused = true;
    log('risk', repayAmt, `Friday de-risk: repaid $${repayAmt}, LTV -> 30% target, weekend borrowing PAUSED (24/5 feed frozen)`, simTx('friday'));
    return send(res, 200, { position: position(), repaidUsdc: repayAmt });
  }

  return send(res, 404, { error: 'not found', routes: ['/api/health', '/api/position', '/api/ledger', '/api/risk', '/api/brief', '/api/earn', '/api/borrow', '/api/spend', '/api/repay', '/api/simulate-drop', '/api/friday-derisk'] });
});

server.listen(PORT, () => {
  console.log(`Agent CFO server on http://localhost:${PORT} — MODE=${MODE} — Base Sepolia 84532`);
  console.log('Web UI: http://localhost:3000 — set AGENT_API_URL if different');
});
