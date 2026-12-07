import { allocationEstimate } from '../../../packages/cfo/src/allocation-preview.ts';
import { publicErrorMessage, publicPaymentReason } from './public-error.ts';
import { borrowingCapacity } from '../../../packages/cfo/src/capacity.ts';
import { deriskRepayment, isDeriskReview } from '../../../packages/cfo/src/derisk.ts';
import { AllocationQuotes } from './allocation-quotes.ts';
import { paymentRequestKey, newRecoveryToken, hasRecoveryToken, expiredAuthorization } from './brief-access.ts';
import { WorkQueue, QueueFullError } from './work-queue.ts';
import { startAutonomy } from './autonomy.ts';
import { createBriefOrder, canonicalPaymentIdentity, parseBriefPayment, validateBriefOrderPayment, type BriefOrder } from './brief-orders.ts';
import { validateArtifact, researchOfferProvenance, type ResearchArtifact } from './research/contract.ts';
import { loadPublishedArtifact } from './research/publication.ts';
import { BRIEF_ALLOCATION, commitBriefSale, unreconciledPaymentUsdc } from './brief-sales.ts';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
import { createHash } from 'node:crypto';
import { CFO_POLICY } from '../../../packages/config/src/policy.ts';
import { TESTNET } from '../../../packages/config/src/testnet.ts';
import { splitRevenue } from './revenue.ts';
import { canBorrowNow, evaluatePosition } from './aave.ts';
import { verifyAndSettle, briefRequirements, X402_FACILITATOR_URL, X402_VERSION, X402_NETWORK, X402_ASSET, BRIEF_AMOUNT_ATOMIC } from './x402.ts';
import { isTestnetConfigured, readTestnetPosition, readWalletBalances, borrowFromHub, repayToHub, buyTestStock, supplyToHub, getHubAddress, getAgentAddress, getOperatorAddress, readMandateStatus, confirmBriefPayment, confirmedRepaymentUsdc, quoteTestStock, ERC20_ABI, publicClient } from './chain.ts';
import { stressTest, isWeekendFreeze, isWeekendDeriskWindow, computeLtvBps, healthFactor } from '../../../packages/cfo/src/risk.ts';
import { loadStore, saveStore, storeMetadata, closeStore, type PersistedLedgerEntry } from './store.ts';

const PORT = Number(process.env.AGENT_PORT ?? 3001);
const HOST = process.env.AGENT_BIND_HOST ?? '127.0.0.1';
const configuredMode = process.env.MODE ?? 'simulation';
if (configuredMode !== 'simulation' && configuredMode !== 'testnet') {
  throw new Error('MODE must be either simulation or testnet.');
}
const MODE = configuredMode;
const PAY_TO = process.env.X402_PAY_TO_ADDRESS ?? '0x0000000000000000000000000000000000000000';
const API_TOKEN = process.env.AGENT_API_TOKEN;
const mutationCounts = new Map<string, { windowStart: number; count: number }>();
const allocationQuotes = new AllocationQuotes();
const protectedRoutes = new Set(['/api/earn', '/api/borrow', '/api/spend', '/api/repay', '/api/treasury/allocate', '/api/friday-derisk', '/api/borrowing/resume', '/api/treasury/supply', '/api/treasury/reconcile']);
let accountingFailure = false;

// App accounting is persisted locally; chain position and wallet balances are
// refreshed from Base Sepolia and never synthesized from ledger entries.
const store = await loadStore();
const accountingContext = [MODE, process.env.T_NVDAC_ADDRESS ?? '', process.env.TEST_LENDING_HUB_ADDRESS ?? '', PAY_TO].join(':').toLowerCase();
if (store.context && store.context !== accountingContext) {
  throw new Error('Accounting store belongs to a different network, wallet, or contract deployment. Use its original configuration or a separate AGENT_STORE_PATH.');
}
store.context = accountingContext;
const ledger = store.ledger as PersistedLedgerEntry[];
const state = store.state;
store.briefOrders ??= {};
store.briefArtifacts ??= {};
let seq = store.seq;
let hubLiquidityUsdc: number | null = null;
let mandate: Awaited<ReturnType<typeof readMandateStatus>> | null = null;
let liveChain: { feedUpdatedAt: number; feedStale: boolean; borrowingFeedStale: boolean; valuationSource: string; collateralUsdc: number; debtUsdc: number; ltvBps: number; healthFactor: number; walletUsdc: number; stockRaw: string; stockUi: number; uiMultiplier: number; stockValueUsdc: number } | null = null;
let liveRefresh: Promise<void> | null = null;

async function persist() {
  store.seq = seq;
  try { await saveStore(store); }
  catch (error) { accountingFailure = true; throw error; }
}

async function refreshLiveChain() {
  if (MODE !== 'testnet') return;
  if (liveRefresh) return liveRefresh;
  liveRefresh = readLiveChain().finally(() => { liveRefresh = null; });
  return liveRefresh;
}
async function readLiveChain() {
  if (!isTestnetConfigured()) throw new Error('testnet wallet or contracts are not configured');
  const blockNumber = await publicClient.getBlockNumber({ cacheTime: 0 });
  const [p, wallet, liquidity, observedMandate] = await Promise.all([
    readTestnetPosition(getHubAddress(), getAgentAddress(), blockNumber),
    readWalletBalances(getAgentAddress(), blockNumber),
    (publicClient.readContract as any)({ address: TESTNET.testUsdc as `0x${string}`, abi: ERC20_ABI, functionName: 'balanceOf', args: [getHubAddress()], blockNumber }),
    readMandateStatus(),
  ]);
  hubLiquidityUsdc = Number(liquidity) / 1e6;
  mandate = observedMandate;
  liveChain = {
    feedUpdatedAt: p.feedUpdatedAt,
    feedStale: p.feedStale,
    borrowingFeedStale: p.borrowingFeedStale,
    valuationSource: p.valuationSource,
    collateralUsdc: p.collateralUsdc,
    debtUsdc: p.debtUsdc,
    ltvBps: p.ltvBps,
    healthFactor: p.healthFactor,
    walletUsdc: wallet.usdc,
    stockRaw: wallet.stockRaw.toString(),
    stockUi: wallet.stockUi,
    uiMultiplier: wallet.uiMultiplier,
    stockValueUsdc: wallet.stockUi * p.navPriceUsdc,
  };
}

function log(type: string, amountUsdc: number, detail: string, txHash: string | null = null, execution: PersistedLedgerEntry['execution'] = MODE === 'simulation' ? 'simulation' : 'accounting') {
  ledger.unshift({
    id: `evt-${++seq}`,
    ts: new Date().toISOString(),
    type,
    amountUsdc,
    detail,
    txHash,
    mode: MODE,
    execution,
  });
  ledger.splice(5000);
  store.seq = seq;
}
function completeExecution(txHash: string, confirmedRepayment?: number) {
  const pending = store.pendingExecution;
  if (!pending) return;
  const { kind } = pending;
  const amountUsdc = kind === 'repay' || kind === 'risk' ? confirmedRepayment : pending.amountUsdc;
  if (amountUsdc === undefined || !Number.isFinite(amountUsdc) || amountUsdc < 0 || amountUsdc > pending.amountUsdc + 0.000001) throw new Error('Confirmed execution amount is missing or exceeds the signed request.');
  if (!ledger.some((entry) => entry.txHash === txHash)) {
    if (kind === 'borrow') state.workingCashUsdc += amountUsdc;
    if (kind === 'repay' || kind === 'risk') {
      state.repaidTotalUsdc += amountUsdc;
      state.pendingDebtRepaymentUsdc = Math.max(0, state.pendingDebtRepaymentUsdc - amountUsdc);
      state.workingCashUsdc = Math.max(0, state.workingCashUsdc - amountUsdc);
    }
    if (kind === 'buy') state.pendingStockUsdc = Math.max(0, state.pendingStockUsdc - amountUsdc);
    if (kind === 'risk') state.weekendBorrowPaused = true;
    log(kind, amountUsdc, kind === 'supply' ? 'Supplied tNVDAc collateral valued at $' + amountUsdc.toFixed(2) + ' on Base Sepolia.' : 'Confirmed Base Sepolia ' + kind + ' of $' + amountUsdc.toFixed(2) + ' test USDC.', txHash, 'onchain');
  }
  store.pendingExecution = null;
}

let reconciliation: Promise<void> | null = null;
async function reconcileExecution() {
  if (reconciliation) return reconciliation;
  reconciliation = reconcilePendingExecution().finally(() => { reconciliation = null; });
  return reconciliation;
}
async function reconcilePendingExecution() {
  const pending = store.pendingExecution;
  if (!pending || MODE !== 'testnet') return;
  if (!pending.txHash) {
    if (pending.phase === 'preparing') { store.pendingExecution = null; await persist(); return; }
    throw new Error('An interrupted legacy treasury submission needs operator reconciliation before further actions. Check the wallet transaction history before clearing the pendingExecution record.');
  }
  let receipt;
  try { receipt = await publicClient.getTransactionReceipt({ hash: pending.txHash as `0x${string}` }); } catch {
    if (pending.serializedTransaction) {
      try { await publicClient.sendRawTransaction({ serializedTransaction: pending.serializedTransaction as `0x${string}` }); } catch { /* Already known/mined and uncertain outcomes keep the original hash. */ }
      try { receipt = await publicClient.waitForTransactionReceipt({ hash: pending.txHash as `0x${string}`, timeout: 15_000 }); } catch { /* Retain the exact signed transaction for recovery. */ }
    }
    if (!receipt) throw new Error('Treasury transaction ' + pending.txHash + ' is still awaiting a receipt. No new transaction was created.');
  }
  if (receipt.status === 'success') completeExecution(pending.txHash, pending.kind === 'repay' || pending.kind === 'risk' ? confirmedRepaymentUsdc(receipt) : undefined);
  else store.pendingExecution = null;
  await persist();
}

async function executeTreasury(kind: 'borrow' | 'repay' | 'buy' | 'risk' | 'supply', amountUsdc: number, limits?: { minStockOut: bigint; deadline: bigint }, stockRaw?: bigint): Promise<{ txHash: string; amountUsdc: number }> {
  await reconcileExecution();
  if (['repay', 'buy', 'risk'].includes(kind) && amountUsdc > Math.max(0, (liveChain?.walletUsdc ?? 0) - protectedCashUsdc()) + 0.0000001) throw new Error('Cash is protected for reserve or unresolved research payments. Reconcile original authorizations before spending.');
  store.pendingExecution = { kind, amountUsdc, txHash: null, phase: 'preparing', createdAt: new Date().toISOString() };
  await persist();
  const onSubmitted = async (txHash: string, serializedTransaction?: string) => {
    if (store.pendingExecution) Object.assign(store.pendingExecution, { txHash, serializedTransaction, phase: 'prepared' });
    await persist();
  };
  let result;
  try {
    result = kind === 'supply' ? await supplyToHub(stockRaw!, onSubmitted)
      : kind === 'borrow' ? await borrowFromHub(amountUsdc, onSubmitted)
      : kind === 'buy' ? await buyTestStock(amountUsdc, onSubmitted, limits)
      : await repayToHub(amountUsdc, onSubmitted);
  } catch (error) {
    // Preparation never broadcasts. A known local failure can safely release its lock.
    if (store.pendingExecution && (!store.pendingExecution.txHash || (error as { beforeBroadcast?: boolean }).beforeBroadcast)) { store.pendingExecution = null; if (!accountingFailure) await persist(); }
    throw error;
  }
  const actual = 'repaidUsdc' in result ? result.repaidUsdc as number : amountUsdc;
  completeExecution(result.txHash, actual);
  await persist();
  return { ...result, amountUsdc: actual };
}

function simTx(prefix: string) {
  return MODE === 'testnet' ? null : `sim-${prefix}-${Date.now().toString(36)}`;
}
function position() {
  const collateralUsdc = liveChain?.collateralUsdc ?? state.simCollateralUsdc;
  const debtUsdc = liveChain?.debtUsdc ?? state.simDebtUsdc;
  const ltvBps = liveChain?.ltvBps ?? computeLtvBps(debtUsdc, collateralUsdc);
  // Public sale metadata comes from confirmed entitlement + matching ledger
  // receipt. Never return the private receipt or buyer recovery capability.
  const lastSale = ledger.find(entry => entry.type === 'earn' && entry.txHash && store.paidBriefs[entry.txHash.toLowerCase()]);
  const saleArtifact = lastSale ? store.paidBriefs[lastSale.txHash!.toLowerCase()].artifact as ResearchArtifact | undefined : undefined;
  return {
    lastConfirmedSale: lastSale ? {
      ts: Date.parse(lastSale.ts), amountUsdc: lastSale.amountUsdc, txHash: lastSale.txHash,
      execution: lastSale.execution === 'onchain' ? 'testnet' : 'simulation',
      ...(saleArtifact ? { artifactId: saleArtifact.artifactId, artifactHash: saleArtifact.artifactHash } : {}),
    } : null,
    collateralUsdc,
    debtUsdc,
    pendingExecution: store.pendingExecution ? { kind: store.pendingExecution.kind, amountUsdc: store.pendingExecution.amountUsdc, txHash: store.pendingExecution.txHash, phase: store.pendingExecution.phase, createdAt: store.pendingExecution.createdAt } : null,
    hubLiquidityUsdc,
    borrowCapacityUsdc: borrowingCapacity(collateralUsdc, debtUsdc, hubLiquidityUsdc, MODE !== 'testnet' || !liveChain || liveChain.borrowingFeedStale || !mandate?.executionReady || mandate?.vaultBorrowPaused || state.weekendBorrowPaused || isWeekendDeriskWindow(), { maxAgentLtvBps: mandate?.maxAgentLtvBps ?? CFO_POLICY.maxAgentLtvBps, maxBorrowUsdc: mandate?.maxBorrowUsdc ?? CFO_POLICY.maxBorrowUsdc }),
    eligibleCashUsdc: liveChain ? Math.max(0, liveChain.walletUsdc - protectedCashUsdc()) : null,
    protectedPendingPaymentUsdc: unreconciledPaymentUsdc(store),
    protectedCashUsdc: protectedCashUsdc(),

    cashUsdc: liveChain?.walletUsdc ?? state.simCashUsdc,
    walletUsdc: liveChain?.walletUsdc ?? null,
    tNvdacWalletRaw: liveChain?.stockRaw ?? null,
    tNvdacWalletUi: liveChain?.stockUi ?? null,
    tNvdacWalletValueUsdc: liveChain?.stockValueUsdc ?? null,
    tNvdacUiMultiplier: liveChain?.uiMultiplier ?? null,
    mirroredFeedUpdatedAt: liveChain?.feedUpdatedAt ?? null,
    mirroredFeedStale: liveChain?.feedStale ?? false,
    borrowingFeedStale: liveChain?.borrowingFeedStale ?? false,
    vaultBorrowPaused: mandate?.vaultBorrowPaused ?? false,
    maxAgentLtvBps: mandate?.maxAgentLtvBps ?? CFO_POLICY.maxAgentLtvBps,
    maxBorrowUsdc: mandate?.maxBorrowUsdc ?? CFO_POLICY.maxBorrowUsdc,
    reserveFloorUsdc: mandate?.reserveFloorUsdc ?? 0,
    valuationSource: liveChain?.valuationSource ?? null,
    reserveUsdc: state.reserveUsdc,
    pendingDebtRepaymentUsdc: state.pendingDebtRepaymentUsdc,
    pendingStockUsdc: state.pendingStockUsdc,
    spentTodayUsdc: state.spentTodayUsdc,
    revenueTotalUsdc: state.revenueTotalUsdc,
    weekendBorrowPaused: state.weekendBorrowPaused,
    weekendFreeze: isWeekendFreeze(),
    weekendDeriskWindow: isWeekendDeriskWindow(),
    dataSource: liveChain ? 'onchain' : MODE === 'simulation' ? 'simulation' : 'unavailable',
    ltvBps,
    ltvPct: ltvBps / 100,
    ltvUnbounded: debtUsdc > 0 && collateralUsdc <= 0,
    healthFactor: debtUsdc <= 0 ? null : Math.round((liveChain?.healthFactor ?? healthFactor(collateralUsdc, debtUsdc)) * 100) / 100,
    borrowApyPct: 4.0, // TestLendingHub demo APR; Aave observed ~3.68% on mainnet
    interestPerDayUsdc: Math.round((debtUsdc * 0.04 / 365) * 100) / 100,
  };
}
function protectedCashUsdc() { return state.reserveUsdc + unreconciledPaymentUsdc(store); }

/** Only a deliberately published, validated revision can invite a new payment. */
async function preparedArtifact(): Promise<ResearchArtifact> {
  const allowReferenceDemo = MODE === 'testnet' && process.env.RESEARCH_ALLOW_REFERENCE_DEMO === 'true';
  const path = process.env.RESEARCH_ARTIFACT_PATH;
  if (path) {
    // The dated reference exception requires the deliberate durable publisher;
    // a direct-file development override must still satisfy the real writer gate.
    return validateArtifact(JSON.parse(await readFile(resolve(path), 'utf8')), { requireSaleable: true, requireFreshCoverage: true });
  }
  return loadPublishedArtifact(process.env.RESEARCH_PUBLICATION_DIR ?? fileURLToPath(new URL('../../../.private/research/', import.meta.url)), { allowReferenceDemo });
}

/** Verify the presented signature BEFORE using a public payer/nonce as a key. */
async function originalPayment(header: string) {
  const auth = await expiredAuthorization(header, PAY_TO);
  const canonical = canonicalPaymentIdentity(header);
  const raw = paymentRequestKey(header);
  const match = Object.entries(store.paymentRequests).find(([key, request]) => key === canonical || key === raw || (request.payer.toLowerCase() === auth.from.toLowerCase() && request.nonce?.toLowerCase() === auth.nonce.toLowerCase()));
  if (match) {
    const request = match[1];
    if (request.payer.toLowerCase() !== auth.from.toLowerCase() || (request.nonce && request.nonce.toLowerCase() !== auth.nonce.toLowerCase())) throw new RequestError('Original authorization does not match the saved attempt.');
    if (request.authorizationHash && request.authorizationHash !== authorizationTermsHash(header)) throw new RequestError('Signed authorization terms differ from the original attempt.');
    return { key: match[0], raw, canonical, request };
  }
  return { key: canonical, raw, canonical, request: undefined };
}
function authorizationTermsHash(header: string) {
  return createHash('sha256').update(JSON.stringify(parseBriefPayment(header).authorization)).digest('hex');
}
async function mainnetNav() {
  try {
    const r = await fetch('https://api.coinbase.com/v1/tokenized-stocks?include_zero_supply=false&page_size=500', { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const d = (await r.json()) as { tokens?: Array<{ symbol: string; nav_price?: number; nav_price_updated_at?: string; multiplier?: number }> };
    const nvda = d.tokens?.find((t) => t.symbol === 'NVDAc');
    return nvda ? { navPriceUsd: nvda.nav_price, updatedAt: nvda.nav_price_updated_at, multiplier: nvda.multiplier } : null;
  } catch {
    return null;
  }
}
function send(res: ServerResponse, status: number, body: unknown, extraHeaders: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extraHeaders });
  res.end(JSON.stringify(body));
}
// x402 v2 challenge: JSON body + PAYMENT-REQUIRED header (base64 JSON),
// so both v1-style and v2-style clients can read the terms.
function paymentRequiredBody(order?: BriefOrder, artifact?: ResearchArtifact) {
  return {
    x402Version: X402_VERSION,
    error: 'Payment Required',
    accepts: [briefRequirements(PAY_TO)],
    product: 'NVDA Research Brief — $5 test USDC (Base Sepolia)',
    ...(order ? { order } : {}),
    ...(artifact ? { artifact: { artifactId: artifact.artifactId, artifactHash: artifact.artifactHash, schemaVersion: artifact.schemaVersion, reportingPeriod: artifact.payload.reportingPeriod, evidenceCheckedAt: artifact.payload.evidenceCheckedAt, generatedAt: artifact.payload.generatedAt, revision: artifact.payload.revision, provenance: researchOfferProvenance(artifact) } } : {}),
  };
}
function paymentRequiredHeaders(order?: BriefOrder, artifact?: ResearchArtifact) {
  return {
    'PAYMENT-REQUIRED': Buffer.from(JSON.stringify(paymentRequiredBody(order, artifact))).toString('base64'),
  };
}
class RequestError extends Error { constructor(message: string, readonly status = 400) { super(message); } }
const parsedBodies = new WeakMap<IncomingMessage, Record<string, unknown>>();
async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const cached = parsedBodies.get(req);
  if (cached) return cached;
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const c of req) {
    total += (c as Buffer).length;
    if (total > 1024 * 1024) throw new RequestError('Request body exceeds 1 MB.', 413);
    chunks.push(c as Buffer);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { throw new RequestError('Request body must contain valid JSON.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError('Request body must be a JSON object.');
  parsedBodies.set(req, body);
  return body;
}

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Cache-Control': 'no-store' }); return res.end(); }

  const mutatesTreasury = req.method === 'POST' && protectedRoutes.has(url.pathname);
  if (req.method === 'POST' && (accountingFailure || !storeMetadata().persistenceHealthy)) return send(res, 503, { error: 'Accounting persistence failed. Writes are paused; repair storage and restart before recovery.' });
  if (mutatesTreasury && (MODE === 'testnet' || process.env.NODE_ENV === 'production') && !API_TOKEN) {
    return send(res, 503, { error: 'Treasury actions are disabled: configure AGENT_API_TOKEN before exposing this service.' });
  }
  if (mutatesTreasury && API_TOKEN && req.headers['x-agent-token'] !== API_TOKEN) {
    return send(res, 401, { error: 'Unauthorized agent action.' });
  }
  if (mutatesTreasury) {
    await readBody(req);
    if (MODE === 'testnet' && url.pathname !== '/api/treasury/reconcile') {
      const mandate = await readMandateStatus();
      if (!mandate.executionReady) return send(res, 503, { error: mandate.mandateError });
    }
    try { await reconcileExecution(); }
    catch (error) { return send(res, 409, { error: publicErrorMessage(error, 'Pending execution requires reconciliation. Check the original transaction receipt before retrying.') }); }
    const address = req.socket.remoteAddress ?? 'unknown';
    const now = Date.now();
    const current = mutationCounts.get(address);
    const next = !current || now - current.windowStart >= 60_000 ? { windowStart: now, count: 1 } : { ...current, count: current.count + 1 };
    mutationCounts.set(address, next);
    if (next.count > 30) return send(res, 429, { error: 'Too many treasury actions. Try again in a minute.' });
  }

  // Health — web UI polls this first
  if (url.pathname === '/api/health' && req.method === 'GET') {
    return send(res, 200, {
      ok: true, apiVersion: 2, mode: MODE, network: 'Base Sepolia', chainId: TESTNET.chainId,
      rpcConfigured: Boolean(process.env.BASE_SEPOLIA_RPC_URL ?? TESTNET.rpc), testUsdc: TESTNET.testUsdc,
      tNvdac: process.env.T_NVDAC_ADDRESS ?? null,
      testLendingHub: process.env.TEST_LENDING_HUB_ADDRESS ?? null,
      mirroredNavFeed: process.env.MIRRORED_NAV_FEED_ADDRESS ?? null,
      testStockDesk: process.env.TEST_STOCK_DESK_ADDRESS ?? null,
      testnetConfigured: isTestnetConfigured(),
      agentWallet: isTestnetConfigured() ? getAgentAddress() : null,
      treasuryAddress: process.env.AGENT_TREASURY_VAULT_ADDRESS ?? null,
      operatorWallet: isTestnetConfigured() ? getOperatorAddress() : null,
      ...await readMandateStatus(),
      stockDeskConfigured: Boolean(process.env.TEST_STOCK_DESK_ADDRESS),
      payToMatchesAgent: !isTestnetConfigured() || PAY_TO.toLowerCase() === getAgentAddress().toLowerCase(),
      accountingStore: storeMetadata().driver,
      accounting: storeMetadata(),
      autonomy: { ...autonomy.status, lastError: autonomy.status.lastError ? publicErrorMessage(autonomy.status.lastError, 'Autonomy paused after an error. Check treasury availability and operator configuration.') : null },
      pendingExecution: store.pendingExecution ? { kind: store.pendingExecution.kind, amountUsdc: store.pendingExecution.amountUsdc, txHash: store.pendingExecution.txHash, phase: store.pendingExecution.phase, createdAt: store.pendingExecution.createdAt } : null,
      accountingHealthy: !accountingFailure && storeMetadata().persistenceHealthy,
      mutationAuthenticationConfigured: Boolean(API_TOKEN),
      x402: { facilitatorConfigured: Boolean(X402_FACILITATOR_URL), network: X402_NETWORK, asset: X402_ASSET, amountAtomic: BRIEF_AMOUNT_ATOMIC, payTo: PAY_TO },
      policy: { maxAgentLtvBps: CFO_POLICY.maxAgentLtvBps, maxBorrowUsdc: CFO_POLICY.maxBorrowUsdc, revenueSplitBps: CFO_POLICY.revenueSplitBps },
    });
  }
  if (url.pathname === '/api/position' && req.method === 'GET') {
    try { await refreshLiveChain(); } catch (e) { return send(res, 503, { error: publicErrorMessage(e, 'Base Sepolia position unavailable. Check the RPC connection and configured contracts, then retry.') }); }
    const nav = await mainnetNav();
    return send(res, 200, { ...position(), nav, weekendFreeze: isWeekendFreeze() });
  }
  if (url.pathname === '/api/ledger' && req.method === 'GET') {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
    const cursor = url.searchParams.get('cursor');
    const offset = cursor ? ledger.findIndex(entry => entry.id === cursor) + 1 : 0;
    if (cursor && offset === 0) return send(res, 410, { error: 'Activity cursor is no longer retained. Refresh history.' });
    const page = ledger.slice(offset, offset + limit);
    return send(res, 200, { ledger: page, total: ledger.length, nextCursor: offset + page.length < ledger.length ? page.at(-1)?.id : null, totals: { revenueUsdc: state.revenueTotalUsdc, repaidUsdc: state.repaidTotalUsdc ?? ledger.filter(entry => entry.type === 'repay' || entry.type === 'risk').reduce((sum, entry) => sum + entry.amountUsdc, 0) } });
  }
  if (url.pathname === '/api/brief' && req.method === 'GET') {
    const txHash = url.searchParams.get('txHash')?.toLowerCase();
    const paid = txHash ? store.paidBriefs[txHash] : null;
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!paid || !hasRecoveryToken(token, paid.recoveryToken)) return send(res, 404, { error: 'No brief found for that receipt and recovery token.' });
    if (paid.artifact) validateArtifact(paid.artifact);
    return send(res, 200, paid);
  }
  if (url.pathname === '/api/brief/sample' && req.method === 'GET') {
    try {
      let offer: Record<string, unknown> | null = null;
      try { const artifact = await preparedArtifact(); offer = { artifactId: artifact.artifactId, artifactHash: artifact.artifactHash, evidenceCheckedAt: artifact.payload.evidenceCheckedAt, provenance: researchOfferProvenance(artifact) }; } catch { /* Sample remains independently readable. */ }
      const sample = validateArtifact(JSON.parse(await readFile(fileURLToPath(new URL('../../../docs/research/reference-brief.json', import.meta.url)), 'utf8')));
      return send(res, 200, { sample, saleAvailable: offer !== null, offer, label: 'Public checked reference sample; any sale separately identifies its writing method, dates and immutable hash' });
    } catch { return send(res, 503, { error: 'Research sample is being prepared; no payment is requested.' }); }
  }
  if (url.pathname === '/api/brief/reconcile' && req.method === 'POST') {
    const header = req.headers['x-payment'];
    if (typeof header !== 'string') return send(res, 400, { error: 'Original signed payment request required.' });
    let original;
    try { original = await originalPayment(header); }
    catch { return send(res, 400, { error: 'Invalid original buyer signature.' }); }
    const requestKey = original.key;
    const prior = original.request;
    if (prior?.txHash && store.paidBriefs[prior.txHash.toLowerCase()]) {
      const brief = store.paidBriefs[prior.txHash.toLowerCase()];
      if (!brief.recoveryToken) { brief.recoveryToken = newRecoveryToken(); await persist(); }
      return send(res, 200, { status: 'delivered', brief });
    }
    try {
      if (MODE !== 'testnet') throw new Error('Live authorization reconciliation requires Base Sepolia.');
      const auth = await expiredAuthorization(header, PAY_TO);
      if (prior && !prior.authorizationHash && original.raw !== requestKey) throw new Error('Legacy reconciliation requires the exact original request to prove its original expiry.');
      const block = await publicClient.getBlock({ blockTag: 'latest' });
      if (block.timestamp <= BigInt(auth.validBefore)) throw new Error('Authorization is still valid. Keep the original payment for recovery.');
      const used = await (publicClient.readContract as any)({ address: TESTNET.testUsdc as `0x${string}`, abi: [{ type: 'function', name: 'authorizationState', stateMutability: 'view', inputs: [{ type: 'address', name: 'authorizer' }, { type: 'bytes32', name: 'nonce' }], outputs: [{ type: 'bool' }] }], functionName: 'authorizationState', args: [auth.from, auth.nonce], blockNumber: block.number });
      if (used || prior?.txHash) throw new Error('This authorization may have settled. Recover it using the original transaction hash.');
      for (const [key, request] of Object.entries(store.paymentRequests)) if (request.payer.toLowerCase() === auth.from.toLowerCase() && request.nonce?.toLowerCase() === auth.nonce.toLowerCase()) delete store.paymentRequests[key];
      await persist();
      return send(res, 200, { status: 'unpaid', canStartNewPayment: true });
    } catch (error) { return send(res, 409, { error: publicErrorMessage(error, 'Payment outcome remains unresolved. Keep the original signed payment and retry reconciliation.') }); }
  }
  if (url.pathname === '/api/risk' && req.method === 'GET') {
    try { await refreshLiveChain(); } catch (e) { return send(res, 503, { error: publicErrorMessage(e, 'Base Sepolia position unavailable. Check the RPC connection and configured contracts, then retry.') }); }
    const p = position();
    return send(res, 200, {
      ...p,
      stress: stressTest(p.collateralUsdc, p.debtUsdc, CFO_POLICY.stressDropsPct as unknown as number[]),
      weekendFreeze: isWeekendFreeze(),
      shadowNote: 'The mirrored NAV is the only connected price source. New borrowing is disabled while this feed is frozen.',
    });
  }

  // Sources and generation are never dependencies of paid delivery.
  if (url.pathname === '/api/brief' && req.method === 'POST') {
    const body = await readBody(req);
    const payment = req.headers['x-payment'] ?? req.headers['payment-signature'] ?? req.headers['x402-payment'];
    if (MODE === 'testnet' && !isTestnetConfigured()) return send(res, 503, { error: 'Testnet payment service is not configured.' });
    if (MODE === 'testnet' && PAY_TO.toLowerCase() !== getAgentAddress().toLowerCase()) return send(res, 503, { error: 'Payment recipient must be the verified custody vault.' });
    if ((body.product !== undefined && body.product !== 'NVDA Research Brief') || (body.symbol !== undefined && body.symbol !== 'NVDA') || ['request', 'portfolio', 'trade'].some(key => key in body)) return send(res, 422, { error: 'Only the published NVDA Research Brief is supported. Other stocks, custom claims and portfolio or trade execution are outside this product. No payment was requested.' });
    if (typeof payment !== 'string' || !payment) {
      let artifact: ResearchArtifact;
      try { artifact = await preparedArtifact(); }
      catch { return send(res, 503, { error: 'Research unavailable: no validated current revision is published. No payment requested.' }); }
      const paymentMandate = MODE === 'testnet' ? await readMandateStatus() : null;
      if (paymentMandate && !paymentMandate.executionReady) return send(res, 503, { error: 'Treasury mandate unavailable for new purchases.' });
      if (typeof body.payer !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(body.payer)) return send(res, 400, { error: 'Supply a separate buyer address as payer to request artifact-bound terms.' });
      if ([PAY_TO, ...(MODE === 'testnet' ? [getOperatorAddress(), paymentMandate?.ownerWallet] : [])].filter(Boolean).some(address => address!.toLowerCase() === (body.payer as string).toLowerCase())) return send(res, 422, { error: 'Use a separate buyer wallet; owner, operator and recipient cannot purchase from themselves.' });
      const existingOrder = Object.values(store.briefOrders!).find(order => order.payer.toLowerCase() === (body.payer as string).toLowerCase() && order.artifactId === artifact.artifactId && Date.parse(order.expiresAt) > Date.now());
      const order = existingOrder ?? createBriefOrder({ artifactId: artifact.artifactId, artifactHash: artifact.artifactHash, payer: body.payer, recipient: MODE === 'simulation' && /^0x0{40}$/i.test(PAY_TO) ? '0x0000000000000000000000000000000000000002' : PAY_TO });
      store.briefArtifacts![artifact.artifactId] = artifact as unknown as Record<string, unknown>;
      store.briefOrders![order.orderId] = order;
      await persist();
      return send(res, 402, paymentRequiredBody(order, artifact), paymentRequiredHeaders(order, artifact));
    }
    let requestKey = paymentRequestKey(payment);
    let priorRequest: typeof store.paymentRequests[string] | undefined;
    if (MODE === 'testnet') {
      try { const original = await originalPayment(payment); requestKey = original.key; priorRequest = original.request; }
      catch { return send(res, 400, { error: 'Invalid original buyer signature. Nothing was settled.' }); }
    }
    if (priorRequest?.txHash && store.paidBriefs[priorRequest.txHash.toLowerCase()]) {
      const paid = store.paidBriefs[priorRequest.txHash.toLowerCase()];
      if (body.orderId !== undefined && body.orderId !== priorRequest.orderId) return send(res, 409, { error: 'Original payment is bound to another order.' });
      if (paid.artifact) validateArtifact(paid.artifact);
      if (!paid.recoveryToken) { paid.recoveryToken = newRecoveryToken(); await persist(); }
      return send(res, 200, paid);
    }
    let order: BriefOrder | undefined;
    if (priorRequest?.orderId) {
      order = store.briefOrders![priorRequest.orderId];
      if (body.orderId !== undefined && body.orderId !== order.orderId) return send(res, 409, { error: 'Authorization already belongs to another immutable order.' });
      validateBriefOrderPayment(order, payment, { skipExpiry: true });
    } else if (!priorRequest) {
      order = typeof body.orderId === 'string' ? store.briefOrders![body.orderId] : undefined;
      if (!order) return send(res, 409, { error: 'An artifact-bound order is required. Fresh legacy purchases are retired.' });
      if (MODE === 'testnet') {
        try { validateBriefOrderPayment(order, payment); }
        catch { return send(res, 409, { error: 'Payment does not match a current committed order. Nothing was settled.' }); }
        try { if ((await preparedArtifact()).artifactHash !== order.artifactHash) throw new Error('withdrawn'); }
        catch { return send(res, 409, { error: 'Offer withdrawn for new settlement. Existing signed attempts retain recovery.' }); }
      }
    }
    const artifact = order ? validateArtifact(store.briefArtifacts![order.artifactId]) : undefined;
    if (artifact && artifact.artifactHash !== order!.artifactHash) throw new Error('Stored report differs from the immutable order.');
    let recoveredHash: string | null = priorRequest?.txHash ?? null;
    if (priorRequest && !recoveredHash) {
      const suppliedHash = req.headers['x-settlement-transaction'];
      if (typeof suppliedHash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(suppliedHash)) return send(res, 409, { error: 'Unresolved settlement. No second charge sent. Retry the original request with X-Settlement-Transaction to recover.' });
      try { await confirmBriefPayment(suppliedHash, priorRequest.payer, PAY_TO, priorRequest.nonce); }
      catch { return send(res, 409, { error: 'Recovery receipt unavailable or does not match the original authorization.' }); }
      recoveredHash = suppliedHash;
    }
    const paymentMandate = MODE === 'testnet' && !priorRequest ? await readMandateStatus() : null;
    if (paymentMandate && !paymentMandate.executionReady) return send(res, 503, { error: 'Treasury mandate unavailable for new payments.' });
    const verified = priorRequest && recoveredHash ? { ok: true as const, ...priorRequest, txHash: recoveredHash } : await verifyAndSettle(payment, {
      mode: MODE, payTo: PAY_TO,
      prohibitedPayers: MODE === 'testnet' ? [getOperatorAddress(), ...(paymentMandate?.ownerWallet ? [paymentMandate.ownerWallet] : [])] : [],
      beforeSettle: async ({ payer, nonce }) => {
        store.paymentRequests[requestKey] = { txHash: null, payer, nonce, mode: MODE, orderId: order!.orderId, authorizationId: canonicalPaymentIdentity(payment), authorizationHash: authorizationTermsHash(payment) };
        await persist();
      },
    });
    if (!verified.ok) return send(res, 402, { error: 'Payment unconfirmed. Keep the original signed request and reconcile before another purchase.', reason: publicPaymentReason(verified.reason) });
    const paymentKey = verified.txHash.toLowerCase();
    if (MODE === 'testnet') {
      store.paymentRequests[requestKey] = { ...store.paymentRequests[requestKey], txHash: verified.txHash, payer: verified.payer, mode: verified.mode };
      await persist();
      try { await confirmBriefPayment(verified.txHash, verified.payer, PAY_TO, store.paymentRequests[requestKey].nonce); }
      catch { return send(res, 503, { error: 'Settlement needs chain confirmation. Retry the original request; it will not be settled again.', txHash: verified.txHash }); }
    }
    if (store.paidBriefs[paymentKey]) {
      const paid = store.paidBriefs[paymentKey];
      if (!paid.recoveryToken) { paid.recoveryToken = newRecoveryToken(); await persist(); }
    if (paid.artifact) validateArtifact(paid.artifact);
    return send(res, 200, paid);
    }
    const paidBrief: Record<string, unknown> = {
      brief: artifact ? 'NVDA Research Brief' : 'NVDA Research Brief (legacy educational template)',
      generatedAt: artifact?.payload.generatedAt ?? new Date().toISOString(),
      recoveryToken: newRecoveryToken(),
      ...(artifact ? { artifact, orderId: order!.orderId } : { legacy: true, methodology: 'Recovered legacy template. No company-filing research or model generation was part of this original product.', thesis: 'Bull case: accelerated-computing demand. Bear case: expectations, competition and capital-spending cycles.', sources: [], risks: ['Valuation expectations', 'Competitive products', 'Export restrictions'] }),
      payment: { txHash: verified.txHash, payer: verified.payer, mode: verified.mode },
      allocation: { ...BRIEF_ALLOCATION },
      disclaimer: 'Educational research, not financial advice. Circle USDC and treasury stock are test assets on Base Sepolia.',
    };
    if (commitBriefSale(store, paidBrief, paymentKey)) {
      if (MODE === 'simulation') state.simCashUsdc += 5;
      log('earn', 5, `${MODE === 'testnet' ? 'Confirmed' : 'Simulated'} research sale. Earmarked 2.50 reserve, up to 1.50 debt and at least 1.00 stock; execution is separate.`, verified.txHash, MODE === 'testnet' ? 'onchain' : 'simulation');
    }
    await persist();
    return send(res, 200, paidBrief);
  }

  // Earn (generic revenue, e.g. $10 test payment) — same split as the brief
  if (url.pathname === '/api/earn' && req.method === 'POST') {
    if (MODE === 'testnet') return send(res, 409, { error: 'Manual revenue injection is simulation-only. Use the paid x402 brief to record confirmed revenue.' });
    const b = await readBody(req);
    const amount = typeof b.amountUsdc === 'number' ? b.amountUsdc : NaN;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10000) return send(res, 400, { error: 'Revenue must be between $0.01 and $10,000.' });
    const split = splitRevenue(amount);
    state.reserveUsdc += split.toOperatingReserveUsdc;
    const debtAllocation = Math.min(Math.max(0, state.simDebtUsdc - state.pendingDebtRepaymentUsdc), split.toDebtRepaymentUsdc);
    state.pendingDebtRepaymentUsdc += debtAllocation;
    state.simCashUsdc += amount;
    state.pendingStockUsdc += split.toBuyStockUsdc + split.toDebtRepaymentUsdc - debtAllocation;
    state.revenueTotalUsdc += amount;
    log('earn', amount, `Simulated revenue $${amount} -> reserve earmark $${split.toOperatingReserveUsdc}, debt allocation $${debtAllocation}, pending stock allocation $${state.pendingStockUsdc}.`, simTx('earn'), 'simulation');
    await persist();
    return send(res, 200, { split, position: position() });
  }

  if (url.pathname === '/api/borrow' && req.method === 'POST') {
    const b = await readBody(req);
    const amount = typeof b.amountUsdc === 'number' ? b.amountUsdc : NaN;
    if (!Number.isFinite(amount) || amount <= 0 || amount > CFO_POLICY.maxBorrowUsdc) return send(res, 400, { error: `Borrow amount must be between $0.01 and $${CFO_POLICY.maxBorrowUsdc}.` });
    try { await refreshLiveChain(); } catch (e) { return send(res, 503, { error: publicErrorMessage(e, 'Could not read the live position. Check the Base Sepolia RPC connection and configured contracts, then retry.') }); }
    const p = position();
    if (p.vaultBorrowPaused || state.weekendBorrowPaused || isWeekendDeriskWindow()) return send(res, 409, { error: p.vaultBorrowPaused ? 'The treasury owner has paused borrowing in the vault.' : 'Borrowing is paused for de-risking. Resume borrowing explicitly after the market reopens and a fresh position is available.', position: p });
    if (MODE === 'testnet' && amount > p.borrowCapacityUsdc) return send(res,400,{error:'Amount exceeds current policy and hub liquidity capacity.',position:p});
    if (liveChain?.borrowingFeedStale) return send(res, 400, { error: 'Borrowing requires a valid mirrored NAV no older than 24 hours.', position: p });
    const weekend = isWeekendFreeze();
    const newLtv = computeLtvBps(p.debtUsdc + amount, p.collateralUsdc);
    const check = canBorrowNow({ currentLtvBps: p.ltvBps, currentDebtUsdc: p.debtUsdc, newBorrowUsdc: amount, collateralUsdc: p.collateralUsdc, isWeekend: weekend });
    if (!check.ok) return send(res, 400, { error: check.reason, position: p });
    if (newLtv > CFO_POLICY.maxAgentLtvBps) return send(res, 400, { error: `This borrow would reach ${newLtv / 100}% LTV, above the ${CFO_POLICY.maxAgentLtvBps / 100}% agent limit.`, position: p });
    // TESTNET: real TestLendingHub.borrow() via viem (apps/agent/src/chain.ts).
    // Requires MODE=testnet + all deploy addresses + AGENT_PRIVATE_KEY.
    if (MODE === 'testnet') {
      if (!isTestnetConfigured()) {
        return send(res, 400, { error: 'Testnet not configured: set MODE=testnet + T_NVDAC_ADDRESS + TEST_LENDING_HUB_ADDRESS + MIRRORED_NAV_FEED_ADDRESS + AGENT_PRIVATE_KEY — deploy first (docs/TESTNET_DEPLOY.md)' });
      }
      try {
        const { txHash } = await executeTreasury('borrow', amount);
        await persist();
        await refreshLiveChain();
        return send(res, 200, { position: position(), txHash, chain: liveChain });
      } catch (e) {
        return send(res, 500, { error: publicErrorMessage(e, 'Borrow transaction could not be confirmed. Check the pending execution and original receipt before retrying.'), position: p });
      }
    }
    state.simDebtUsdc += amount;
    state.simCashUsdc += amount;
    state.workingCashUsdc += amount;
    log('borrow', amount, `Simulated borrow $${amount} USDC against tNVDAc.`, simTx('borrow'), 'simulation');
    await persist();
    return send(res, 200, { position: position() });
  }

  if (url.pathname === '/api/borrowing/resume' && req.method === 'POST') {
    try { await refreshLiveChain(); } catch { return send(res, 503, { error: 'A fresh position is required before resuming borrowing.' }); }
    const p = position();
    if (p.vaultBorrowPaused || isWeekendDeriskWindow() || isWeekendFreeze() || liveChain?.borrowingFeedStale || p.ltvBps > p.maxAgentLtvBps || p.debtUsdc > p.maxBorrowUsdc) return send(res, 409, { error: p.vaultBorrowPaused ? 'Only the treasury owner can clear the vault borrowing pause.' : 'Borrowing can resume only after reopening, with fresh NAV and debt within the mandate.', position: p });
    state.weekendBorrowPaused = false;
    log('policy', 0, 'Operator resumed application borrowing after checking market hours, NAV freshness and LTV.');
    await persist();
    return send(res, 200, { position: position() });
  }

  if (url.pathname === '/api/treasury/quote' && req.method === 'GET') {
    try { await refreshLiveChain(); } catch { return send(res,503,{error:'Live treasury unavailable'}); }
    const p = position();
    if (p.walletUsdc == null || !Number.isFinite(p.walletUsdc)) return send(res, 503, { error: 'Observed treasury wallet cash is unavailable.' });
    const candidate = allocationEstimate(p.debtUsdc, p.walletUsdc, p.reserveUsdc, p.pendingDebtRepaymentUsdc, p.pendingStockUsdc, !!process.env.TEST_STOCK_DESK_ADDRESS);
    const stock = await quoteTestStock(candidate.stock, candidate.repayment);
    // Keep every preview amount tied to this snapshot, including stock left pending.
    const estimate = stock.eligible ? { ...candidate, stock: stock.amountUsdc, pendingStock: candidate.pendingStock + candidate.stock - stock.amountUsdc, walletAfter: candidate.walletAfter + candidate.stock - stock.amountUsdc } : allocationEstimate(p.debtUsdc, p.walletUsdc, p.reserveUsdc, p.pendingDebtRepaymentUsdc, p.pendingStockUsdc, false);
    return send(res, 200, allocationQuotes.issue({ position: p, repaymentUsdc: estimate.repayment, stockAmountUsdc: estimate.stock, estimate, stock }));
  }

  if (url.pathname === '/api/treasury/reconcile' && req.method === 'POST') {
    try { await refreshLiveChain(); }
    catch { return send(res, 503, { error: 'The pending transaction was reconciled, but current treasury balances are unavailable.' }); }
    return send(res, 200, { pendingExecution: position().pendingExecution, position: position() });
  }

  if (url.pathname === '/api/treasury/supply' && req.method === 'POST') {
    if (MODE !== 'testnet' || !isTestnetConfigured()) return send(res, 409, { error: 'Collateral supply requires configured Base Sepolia execution.' });
    const body = await readBody(req);
    if (typeof body.stockRaw !== 'string' || !/^[1-9][0-9]*$/.test(body.stockRaw) || body.stockRaw.length > 78) return send(res, 400, { error: 'Supply requires a positive exact raw token amount.' });
    try {
      await refreshLiveChain();
      const amount = BigInt(body.stockRaw);
      const available = BigInt(liveChain?.stockRaw ?? '0');
      if (amount > available || liveChain?.feedStale) return send(res, 409, { error: 'Stock balance or fresh valuation is insufficient for this supply.', position: position() });
      const value = available > 0n ? (liveChain?.stockValueUsdc ?? 0) * Number(amount) / Number(available) : 0;
      if (!Number.isFinite(value) || value <= 0) return send(res, 409, { error: 'Stock valuation is too small or unavailable for this supply.', position: position() });
      const result = await executeTreasury('supply', value, undefined, amount);
      await refreshLiveChain();
      return send(res, 200, { ...result, stockRaw: amount.toString(), position: position() });
    } catch (error) { return send(res, 502, { error: publicErrorMessage(error, 'Collateral supply could not be confirmed. Check the pending execution and original receipt before retrying.'), position: position() }); }
  }

  if (url.pathname === '/api/treasury/allocate' && req.method === 'POST') {
    if (MODE !== 'testnet' || !isTestnetConfigured()) return send(res, 409, { error: 'Allocation execution requires a configured Base Sepolia wallet and lending hub.' });
    try { await refreshLiveChain(); } catch (e) { return send(res, 503, { error: publicErrorMessage(e, 'Could not reconcile Base Sepolia. Check the RPC connection and configured contracts, then retry.') }); }
    if (PAY_TO.toLowerCase() !== getAgentAddress().toLowerCase()) return send(res, 409, { error: 'Payment recipient and agent wallet differ. Allocation is paused to prevent moving funds from the wrong wallet.' });
    const body = await readBody(req);
    let approved;
    try { approved = allocationQuotes.consume(body.quoteId, position()); }
    catch (error) { return send(res, 409, { error: publicErrorMessage(error, 'Review a fresh allocation quote.') }); }

    const executions: Array<{ kind: string; amountUsdc: number; txHash: string }> = [];
    try {
      if ((liveChain?.debtUsdc ?? 0) <= 0 && state.pendingDebtRepaymentUsdc > 0) {
        state.pendingStockUsdc += state.pendingDebtRepaymentUsdc;
        state.pendingDebtRepaymentUsdc = 0;
      } else if ((liveChain?.debtUsdc ?? 0) < state.pendingDebtRepaymentUsdc) {
        state.pendingStockUsdc += state.pendingDebtRepaymentUsdc - (liveChain?.debtUsdc ?? 0);
        state.pendingDebtRepaymentUsdc = liveChain?.debtUsdc ?? 0;
      }
      const due = Math.min(approved.repaymentUsdc, state.pendingDebtRepaymentUsdc, liveChain?.debtUsdc ?? 0, Math.max(0, (liveChain?.walletUsdc ?? 0) - state.reserveUsdc));
      if (due > 0) {
        const { txHash, amountUsdc } = await executeTreasury('repay', due);
        executions.push({ kind: 'debt repayment', amountUsdc, txHash });
        await refreshLiveChain();
      }

      const eligibleBalance = Math.max(0, (liveChain?.walletUsdc ?? 0) - state.reserveUsdc);
      const stockBuy = Math.min(approved.stockAmountUsdc, state.pendingStockUsdc, eligibleBalance);
      const stockQuote = await quoteTestStock(stockBuy);
      if (stockBuy > 0 && BigInt(stockQuote.stockRaw) < BigInt(approved.stock.stockRaw)) throw new Error('Stock output fell below the reviewed quantity. Review a new quote.');
      if (stockBuy > 0 && stockQuote.eligible) {
        const { txHash } = await executeTreasury('buy', stockBuy, { minStockOut: BigInt(approved.stock.stockRaw), deadline: BigInt(Math.floor(Date.parse(approved.expiresAt) / 1000)) });
        executions.push({ kind: 'test stock purchase', amountUsdc: stockBuy, txHash });
        await refreshLiveChain();
      }
      await persist();
      return send(res, 200, { executions, stockPendingReason: stockQuote.eligible ? null : stockQuote.reason, pendingDebtRepaymentUsdc: state.pendingDebtRepaymentUsdc, pendingStockUsdc: state.pendingStockUsdc, position: position() });
    } catch (e) {
      await persist();
      return send(res, 502, { error: `Allocation stopped after ${executions.length} confirmed action(s): ${publicErrorMessage(e, 'Check the pending execution and original receipt before retrying.')}`, executions, pendingDebtRepaymentUsdc: state.pendingDebtRepaymentUsdc, pendingStockUsdc: state.pendingStockUsdc });
    }
  }

  if (url.pathname === '/api/spend' && req.method === 'POST') {
    if (MODE === 'testnet') return send(res, 409, { error: 'No compute vendor is connected. This release records demo operating costs only; it does not send a payment.' });
    const b = await readBody(req);
    const amount = typeof b.amountUsdc === 'number' ? b.amountUsdc : NaN;
    const category = String(b.category ?? 'compute');
    if (!Number.isFinite(amount) || amount <= 0) return send(res, 400, { error: 'Spend must be a positive amount.' });
    if (!CFO_POLICY.allowedSpend.includes(category as never)) return send(res, 400, { error: `Category ${category} not allowed` });
    if (amount > CFO_POLICY.maxSingleSpendUsdc) return send(res, 400, { error: `Exceeds max single spend $${CFO_POLICY.maxSingleSpendUsdc}` });
    const today = new Date().toISOString().slice(0, 10);
    if (state.lastSpendDate !== today) { state.lastSpendDate = today; state.spentTodayUsdc = 0; }
    if (state.spentTodayUsdc + amount > CFO_POLICY.dailySpendCapUsdc) return send(res, 400, { error: `Exceeds daily spend cap $${CFO_POLICY.dailySpendCapUsdc}` });
    if (Math.max(0, state.simCashUsdc - state.reserveUsdc) < amount) return send(res, 400, { error: 'Not enough simulated cash above the reserve earmark.' });
    state.spentTodayUsdc += amount;
    state.simCashUsdc -= amount;
    state.workingCashUsdc = Math.max(0, state.workingCashUsdc - amount);
    // Ledger-only: there is no real compute vendor on testnet, so this is a
    // recorded spend, NOT an onchain payment. txHash is null on purpose.
    log('spend', amount, `Simulated operating cost: $${amount} ${category}; no vendor payment was sent.`, null, 'simulation');
    await persist();
    return send(res, 200, { position: position(), onchain: false, note: 'Spend is recorded in the ledger only; no onchain vendor payment exists in this demo.' });
  }

  if (url.pathname === '/api/repay' && req.method === 'POST') {
    const b = await readBody(req);
    const amount = typeof b.amountUsdc === 'number' ? b.amountUsdc : NaN;
    if (!Number.isFinite(amount) || amount <= 0) return send(res, 400, { error: 'Repayment must be a positive amount.' });
    if (MODE === 'testnet') {
      if (!isTestnetConfigured()) {
        return send(res, 400, { error: 'Testnet not configured: set MODE=testnet + T_NVDAC_ADDRESS + TEST_LENDING_HUB_ADDRESS + MIRRORED_NAV_FEED_ADDRESS + AGENT_PRIVATE_KEY — deploy first (docs/TESTNET_DEPLOY.md)' });
      }
      try { await refreshLiveChain(); } catch (e) { return send(res, 503, { error: publicErrorMessage(e, 'Could not read the live position. Check the Base Sepolia RPC connection and configured contracts, then retry.') }); }
      const spendableWalletUsdc = Math.max(0, (liveChain?.walletUsdc ?? 0) - state.reserveUsdc);
      const capped = Math.min(amount, liveChain?.debtUsdc ?? 0, spendableWalletUsdc);
      if (capped <= 0) return send(res, 400, { error: 'No debt to repay', position: position() });
      try {
        const { txHash } = await executeTreasury('repay', capped);
        await persist();
        await refreshLiveChain();
        return send(res, 200, { position: position(), txHash, chain: liveChain });
      } catch (e) {
        return send(res, 500, { error: publicErrorMessage(e, 'Repayment could not be confirmed. Check the pending execution and original receipt, plus wallet test USDC and Sepolia ETH for gas, before retrying.'), position: position() });
      }
    }
    const repaid = Math.min(amount, state.simDebtUsdc, Math.max(0, state.simCashUsdc - state.reserveUsdc));
    if (repaid <= 0) return send(res, 400, { error: 'No repayable debt or cash above reserve.', position: position() });
    state.simDebtUsdc = Math.max(0, state.simDebtUsdc - repaid);
    state.simCashUsdc = Math.max(0, state.simCashUsdc - repaid);
    state.workingCashUsdc = Math.max(0, state.workingCashUsdc - repaid);
    state.pendingDebtRepaymentUsdc = Math.max(0, state.pendingDebtRepaymentUsdc - repaid);
    state.repaidTotalUsdc += repaid;
    log('repay', repaid, `Simulated repayment of $${repaid} USDC debt.`, simTx('repay'), 'simulation');
    await persist();
    return send(res, 200, { position: position() });
  }

  if (url.pathname === '/api/simulate-drop' && req.method === 'POST') {
    const b = await readBody(req);
    const dropPct = Number(b.dropPct ?? 15);
    try { await refreshLiveChain(); } catch (e) { return send(res, 503, { error: publicErrorMessage(e, 'Could not read current position. Check the Base Sepolia RPC connection and configured contracts, then retry.') }); }
    if (!Number.isFinite(dropPct) || dropPct < 0 || dropPct > 100) return send(res, 400, { error: 'Drop must be between 0% and 100%.' });
    const p = position();
    const newCollateral = p.collateralUsdc * (1 - dropPct / 100);
    const newLtv = computeLtvBps(p.debtUsdc, newCollateral);
    const action = `Scenario only: a ${dropPct}% NAV drop takes collateral from $${p.collateralUsdc.toFixed(2)} to $${newCollateral.toFixed(2)} and LTV to ${(newLtv / 100).toFixed(2)}%. No funds moved.`;
    return send(res, 200, { position: p, scenario: { dropPct, collateralAfterUsdc: newCollateral, ltvBps: newLtv, healthFactor: p.debtUsdc <= 0 ? null : Math.round(healthFactor(newCollateral, p.debtUsdc) * 100) / 100 }, action, simulated: true });
  }

  if (url.pathname === '/api/friday-derisk' && req.method === 'POST') {
    const reviewed = await readBody(req);
    if (!isDeriskReview(reviewed)) return send(res, 400, { error: 'Review a valid repayment maximum and de-risk target before executing.' });
    try { await refreshLiveChain(); } catch (e) { return send(res, 503, { error: publicErrorMessage(e, 'Could not read current position. Check the Base Sepolia RPC connection and configured contracts, then retry.') }); }
    const p = position();
    const { targetLtvBps, repaymentUsdc: repayAmt } = deriskRepayment(p);
    if (reviewed.targetLtvBps !== targetLtvBps || repayAmt > reviewed.maxRepaymentUsdc) {
      return send(res, 409, { error: 'The de-risk target or required repayment changed beyond the reviewed maximum. Review the current position again.', position: p });
    }
    if (repayAmt <= 0) {
      state.weekendBorrowPaused = true;
      log('policy', 0, `Borrowing paused; position is already within the ${targetLtvBps / 100}% de-risk target.`);
      await persist();
      return send(res, 200, { position: position(), repaidUsdc: 0, message: `Position is already below the ${targetLtvBps / 100}% weekend target. Borrowing remains paused.` });
    }
    if (MODE === 'testnet') {
      const actual = Math.min(repayAmt, Math.max(0, (liveChain?.walletUsdc ?? 0) - state.reserveUsdc));
      if (actual < repayAmt) return send(res, 400, { error: `Need $${repayAmt.toFixed(2)} wallet USDC to reach the weekend target; wallet has $${(liveChain?.walletUsdc ?? 0).toFixed(2)}.`, position: p });
      try {
        const { txHash, amountUsdc } = await executeTreasury('risk', actual);
        await persist();
        await refreshLiveChain();
        return send(res, 200, { position: position(), repaidUsdc: amountUsdc, txHash });
      } catch (e) { return send(res, 502, { error: publicErrorMessage(e, 'De-risk transaction could not be confirmed. Check the pending execution and original receipt before retrying.'), position: p }); }
    }
    if (repayAmt > Math.max(0, state.simCashUsdc - state.reserveUsdc)) return send(res, 400, { error: 'Insufficient simulated cash above reserve to reach the de-risk target.', position: p });
    state.simDebtUsdc = Math.max(0, state.simDebtUsdc - repayAmt);
    state.simCashUsdc = Math.max(0, state.simCashUsdc - repayAmt);
    state.workingCashUsdc = Math.max(0, state.workingCashUsdc - repayAmt);
    state.pendingDebtRepaymentUsdc = Math.max(0, state.pendingDebtRepaymentUsdc - repayAmt);
    state.repaidTotalUsdc += repayAmt;
    state.weekendBorrowPaused = true;
    log('risk', repayAmt, `Simulated weekend de-risk repayment of $${repayAmt.toFixed(6)} to ${targetLtvBps / 100}% LTV target.`, simTx('friday'), 'simulation');
    await persist();
    return send(res, 200, { position: position(), repaidUsdc: repayAmt });
  }

  return send(res, 404, { error: 'not found', routes: ['/api/health', '/api/position', '/api/ledger', '/api/risk', '/api/brief', '/api/earn', '/api/borrow', '/api/spend', '/api/repay', '/api/treasury/allocate', '/api/simulate-drop', '/api/friday-derisk'] });
}

const treasuryQueue = new WorkQueue(8);
const paymentQueue = new WorkQueue(8);
const scenarioQueue = new WorkQueue(4);
const publicRates = new Map<string, { count: number; start: number }>();
const server = createServer((req, res) => {
  const run = async (): Promise<void> => {
    try { await handleRequest(req, res); }
    catch (error) {
      if (!res.headersSent) { send(res, error instanceof RequestError ? error.status : 500, { error: publicErrorMessage(error, 'Request could not be completed. Check service availability before retrying.') }); return; }
      res.destroy();
    }
  };
  if (req.method === 'POST') {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    const treasury = protectedRoutes.has(pathname);
    // Reject unauthenticated requests before they can occupy the operator queue.
    if (treasury && API_TOKEN && req.headers['x-agent-token'] !== API_TOKEN) return send(res, 401, { error: 'Unauthorized agent action.' });
    if (!treasury) {
      const key = req.socket.remoteAddress ?? 'unknown'; const now = Date.now();
      const prior = publicRates.get(key);
      const rate = !prior || now - prior.start >= 60_000 ? { count: 1, start: now } : { ...prior, count: prior.count + 1 };
      if (publicRates.size >= 4096 && !publicRates.has(key)) publicRates.delete(publicRates.keys().next().value!);
      publicRates.set(key, rate);
      if (rate.count > 60) return send(res, 429, { error: 'Too many public requests. Retry in a minute.' });
    }
    const queue = treasury ? treasuryQueue : pathname.startsWith('/api/brief') ? paymentQueue : scenarioQueue;
    void queue.run(run).catch(error => { if (!res.headersSent) send(res, error instanceof QueueFullError ? 429 : 500, { error: publicErrorMessage(error, 'Request could not be completed. Check service availability before retrying.') }); });
  } else {
    void run();
  }
});

server.requestTimeout = 15_000;
server.headersTimeout = 10_000;
const autonomyEnabled = process.env.AGENT_AUTONOMY_ENABLED === 'true';
if (autonomyEnabled && (!API_TOKEN || MODE !== 'testnet')) throw new Error('Autonomy requires testnet mode and an operator API token.');
const autonomy = startAutonomy({ api: `http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`, token: API_TOKEN ?? '', enabled: autonomyEnabled, supplyStock: process.env.AGENT_AUTONOMY_SUPPLY_STOCK === 'true', intervalMs: Number(process.env.AGENT_AUTONOMY_INTERVAL_MS) || 60_000 });
let shuttingDown = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => {
  if (shuttingDown) return;
  shuttingDown = true;
  autonomy.stop();
  server.close(() => { void closeStore().then(() => process.exit(0), () => process.exit(1)); });
  server.closeIdleConnections();
});
try { await reconcileExecution(); }
catch { console.warn('A pending treasury execution still requires reconciliation; new treasury actions remain paused.'); }
server.listen(PORT, HOST, () => {
  console.log(`Agent CFO server on http://${HOST}:${PORT} — MODE=${MODE} — Base Sepolia 84532`);
  console.log('Web UI: http://localhost:3000 — set AGENT_API_URL if different');
  if (autonomyEnabled) void autonomy.tick();
});
