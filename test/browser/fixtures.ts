import type { BrowserContext, Route } from '@playwright/test';

export const BUYER = `0x${'2'.repeat(40)}`;
export const OTHER_BUYER = `0x${'3'.repeat(40)}`;
export const TREASURY = `0x${'1'.repeat(40)}`;
export const TX_HASH = `0x${'a'.repeat(64)}`;
export const PENDING_KEY = 'agent-cfo:brief-payment:v1';
export const PURCHASES_KEY = 'agent-cfo:brief-purchases:v1';
export const RECOVERY_TOKEN = 'mock-private-recovery-key';
export const PAID_BRIEF = {
  brief: 'Browser recovery research brief', generatedAt: '2026-12-07T12:00:00Z',
  thesis: 'Paid research survives closing the original tab.',
  payment: { txHash: TX_HASH, payer: BUYER, mode: 'testnet' }, recoveryToken: RECOVERY_TOKEN,
};

export function position() {
  return {
    collateralUsdc: 100, debtUsdc: 20, cashUsdc: 50, walletUsdc: 50, reserveUsdc: 20,
    eligibleCashUsdc: 30, pendingDebtRepaymentUsdc: 5, pendingStockUsdc: 4,
    spentTodayUsdc: 0, revenueTotalUsdc: 800, ltvBps: 2000, ltvPct: 20, healthFactor: 3.5,
    borrowApyPct: 4, interestPerDayUsdc: 0.01, borrowCapacityUsdc: 20, hubLiquidityUsdc: 500,
    dataSource: 'onchain', pendingExecution: null,
    tNvdacWalletRaw: '1000000000000000000', tNvdacWalletUi: 1, tNvdacUiMultiplier: 1, tNvdacWalletValueUsdc: 25,
    mirroredFeedUpdatedAt: Math.floor(Date.now() / 1000), mirroredFeedStale: false,
    weekendFreeze: false, weekendBorrowPaused: false, weekendDeriskWindow: false,
    nav: { navPriceUsd: 99, updatedAt: new Date().toISOString() },
  };
}

export async function mockWallet(context: BrowserContext) {
  await context.addInitScript(({ buyer }) => {
    const state = { account: buyer, signatures: 0, methods: [] as string[] };
    (window as any).__mockWallet = state;
    (window as any).ethereum = {
      request: async ({ method }: { method: string }) => {
        state.methods.push(method);
        if (method === 'eth_chainId') return '0x14a34';
        if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [state.account];
        if (method === 'wallet_switchEthereumChain') return null;
        if (method === 'eth_signTypedData_v4') {
          state.signatures++;
          if ((state as any).holdSignature) await new Promise<void>(resolve => { (state as any).releaseSignature = resolve; });
          return `0x${'a'.repeat(130)}`;
        }
        throw new Error(`Unexpected wallet method: ${method}`);
      },
      on: () => {}, removeListener: () => {},
    };
  }, { buyer: BUYER });
}

export async function seedExpiredPayment(context: BrowserContext) {
  const header = Buffer.from(JSON.stringify({
    payload: { authorization: { from: BUYER, to: TREASURY, validBefore: '1', nonce: `0x${'b'.repeat(64)}` }, signature: `0x${'a'.repeat(130)}` },
  })).toString('base64');
  await context.addInitScript(({ key, value }) => { localStorage.setItem(key, value); }, {
    key: PENDING_KEY, value: JSON.stringify({ header, createdAt: '2026-01-01T00:00:00Z' }),
  });
  return header;
}

export type MockApi = {
  position: Record<string, any>;
  health: Record<string, any>;
  posts: Array<{ path: string; body: unknown; payment?: string }>;
  paidSubmissions: number;
  reconcile: 'unpaid' | 'unresolved' | 'delivered';
  receiptAuthorizations: string[];
  retrievalBrief?: Record<string, any>;
  ledger: Array<Record<string, any>>;
  supply?: (route: Route) => Promise<void>;
};

export async function mockApi(context: BrowserContext): Promise<MockApi> {
  const api: MockApi = {
    position: position(),
    health: {
      apiVersion: 2, mode: 'testnet', chainId: 84532, agentWallet: TREASURY,
      treasuryAddress: TREASURY, operatorWallet: `0x${'4'.repeat(40)}`,
      mandateEnforced: true, mandateError: null, executionReady: true,
      testnetConfigured: true, stockDeskConfigured: true, mutationAuthenticationConfigured: false,
      payToMatchesAgent: true, testUsdc: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
      tNvdac: `0x${'5'.repeat(40)}`, testLendingHub: `0x${'6'.repeat(40)}`,
      mirroredNavFeed: `0x${'7'.repeat(40)}`, testStockDesk: `0x${'8'.repeat(40)}`,
    },
    posts: [], paidSubmissions: 0, reconcile: 'unresolved', receiptAuthorizations: [], ledger: [],
  };
  await context.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const headers = request.headers();
    const reply = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (request.method() === 'POST') {
      api.posts.push({ path, body: request.postData() ? JSON.parse(request.postData()!) : undefined, payment: headers['x-payment'] });
    }
    if (path === '/api/health') return reply(api.health);
    if (path === '/api/position') return reply(api.position);
    if (path === '/api/risk') return reply({ stress: [] });
    if (path === '/api/ledger') {
      const start = url.searchParams.has('cursor') ? api.ledger.findIndex(e => e.id === url.searchParams.get('cursor')) + 1 : 0;
      const items = api.ledger.slice(start, start + 50);
      return reply({ ledger: items, total: api.ledger.length, nextCursor: start + items.length < api.ledger.length ? items.at(-1)!.id : null, totals: { revenueUsdc: api.position.revenueTotalUsdc, repaidUsdc: 60 } });
    }
    if (path === '/api/brief/reconcile') {
      if (api.reconcile === 'unpaid') return reply({ status: 'unpaid', canStartNewPayment: true });
      if (api.reconcile === 'delivered') return reply({ status: 'delivered', brief: PAID_BRIEF });
      return reply({ error: 'Settlement remains unresolved. Keep the original request.' }, 409);
    }
    if (path === '/api/brief' && request.method() === 'GET') {
      api.receiptAuthorizations.push(headers.authorization ?? '');
      return headers.authorization === `Bearer ${RECOVERY_TOKEN}` ? reply(api.retrievalBrief ?? PAID_BRIEF) : reply({ error: 'Receipt key required.' }, 404);
    }
    if (path === '/api/brief') {
      if (headers['x-payment']) { api.paidSubmissions++; return reply(PAID_BRIEF); }
      return reply({ accepts: [{ scheme: 'exact', network: 'eip155:84532', amount: '5000000', asset: api.health.testUsdc, payTo: TREASURY, resource: `${url.origin}/api/brief` }] }, 402);
    }
    if (path === '/api/treasury/quote') return reply({
      quoteId: 'reviewed-browser-quote', quotedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(),
      position: api.position, estimate: { repayment: 5, stock: 4, pendingDebt: 0, pendingStock: 0, debtAfter: 15, walletAfter: 41 },
      stockAmountUsdc: 4, stock: { eligible: true, reason: 'Desk inventory and NAV verified', stockRaw: '160000000000000000' },
    });
    if (path === '/api/treasury/allocate') return reply({ executions: [{ kind: 'repay', amountUsdc: 5, txHash: TX_HASH }] });
    if (path === '/api/borrowing/resume') { api.position.weekendBorrowPaused = false; return reply({ position: api.position }); }
    if (path === '/api/treasury/supply' && api.supply) return api.supply(route);
    return reply({ error: `Unexpected mock API request ${request.method()} ${path}` }, 500);
  });
  return api;
}
