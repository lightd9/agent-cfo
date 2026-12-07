import type { AgentStore } from './store.ts';

/** Unknown settlement outcomes can already be cash in the vault. Protect them
 * before allowing any unrelated spend. Canonical aliases count only once. */
export function unreconciledPaymentUsdc(store: AgentStore): number {
  const identities = new Set<string>();
  for (const request of Object.values(store.paymentRequests)) {
    if (request.mode !== 'testnet' || (request.txHash && store.paidBriefs[request.txHash.toLowerCase()])) continue;
    identities.add(request.authorizationId ?? `${request.payer.toLowerCase()}:${request.nonce?.toLowerCase() ?? request.txHash}`);
  }
  return identities.size * 5;
}

/** Commit sale, entitlement and split in the same durable snapshot. The split
 * is deliberately independent of debt observation. Allocation later rolls any
 * unused debt share into stock against an actual, fresh treasury observation. */
export function commitBriefSale(store: AgentStore, paid: Record<string, unknown>, paymentKey: string): boolean {
  if (store.paidBriefs[paymentKey]) return false;
  const payment = paid.payment as { txHash: string };
  if (payment.txHash.toLowerCase() !== paymentKey) throw new Error('Sale receipt identity mismatch.');
  store.paidBriefs[paymentKey] = paid;
  store.state.reserveUsdc += 2.5;
  store.state.pendingDebtRepaymentUsdc += 1.5;
  store.state.pendingStockUsdc += 1;
  store.state.revenueTotalUsdc += 5;
  return true;
}

export const BRIEF_ALLOCATION = {
  revenueUsdc: 5, toOperatingReserveUsdc: 2.5, toDebtRepaymentUsdc: 1.5, toBuyStockUsdc: 1, toStockUsdc: 1,
  reserveType: 'accounting earmark; funds remain in the custody vault',
  debtType: 'up to 1.50 pending execution; unused debt share rolls into stock after observation',
  stockType: 'at least 1.00 pending execution; acquisition requires a confirmed stock desk receipt',
} as const;
