import { CFO_POLICY } from '../../../packages/config/src/policy.ts';
import { deriskRepayment } from '../../../packages/cfo/src/derisk.ts';
import { publicErrorMessage } from './public-error.ts';

type TreasuryObservation = {
  debtUsdc: number; collateralUsdc: number; walletUsdc: number | null; reserveUsdc: number;
  pendingDebtRepaymentUsdc: number; pendingStockUsdc: number; pendingExecution?: unknown;
  mirroredFeedStale: boolean; weekendDeriskWindow: boolean; tNvdacWalletRaw: string | null;
  maxAgentLtvBps?: number;
};
export type AutonomousAction = { kind: 'reconcile' | 'derisk' | 'repay' | 'allocate' | 'supply'; path: string; body: Record<string, unknown> };
/** One bounded action per observation. This worker never originates borrowing. */
export function planAutonomousAction(position: TreasuryObservation, health: { mode: string; mandateEnforced: boolean; accountingHealthy?: boolean }, options: { supplyStock: boolean }): AutonomousAction | null {
  if (health.mode !== 'testnet' || health.accountingHealthy !== true) return null;
  // An already signed action retains its original identity when the owner
  // revokes/rotates the operator. Observe/reconcile that action before applying
  // the current mandate gate to any fresh funds action.
  if (position.pendingExecution) return { kind: 'reconcile', path: '/treasury/reconcile', body: {} };
  if (!health.mandateEnforced) return null;
  if (position.walletUsdc === null) return null;
  const eligible = Math.max(0, position.walletUsdc - position.reserveUsdc);
  const ltv = position.collateralUsdc > 0 ? position.debtUsdc / position.collateralUsdc : position.debtUsdc > 0 ? Infinity : 0;
  const ownerTarget = Number.isFinite(position.maxAgentLtvBps) && position.maxAgentLtvBps! >= 0 ? position.maxAgentLtvBps! : CFO_POLICY.maxAgentLtvBps;
  const riskTarget = Math.min(ownerTarget, CFO_POLICY.maxAgentLtvBps);
  const weekendTarget = Math.min(riskTarget, CFO_POLICY.weekendTargetLtvBps);
  if (position.weekendDeriskWindow && ltv > weekendTarget / 10000) {
    const { repaymentUsdc: needed, targetLtvBps, maxRepaymentUsdc } = deriskRepayment(position);
    if (needed <= eligible) return { kind: 'derisk', path: '/friday-derisk', body: { targetLtvBps, maxRepaymentUsdc } };
    if (eligible > 0) return { kind: 'repay', path: '/repay', body: { amountUsdc: Math.min(eligible, position.debtUsdc) } };
    return null;
  }
  if (ltv >= CFO_POLICY.autoRepayLtvBps / 10000) {
    const needed = position.debtUsdc - position.collateralUsdc * riskTarget / 10000;
    return eligible > 0 ? { kind: 'repay', path: '/repay', body: { amountUsdc: Math.min(needed, eligible, position.debtUsdc) } } : null;
  }
  if (eligible > 0 && position.pendingDebtRepaymentUsdc + position.pendingStockUsdc > 0) return { kind: 'allocate', path: '/treasury/allocate', body: {} };
  if (options.supplyStock && !position.mirroredFeedStale && /^[1-9][0-9]*$/.test(position.tNvdacWalletRaw ?? '')) return { kind: 'supply', path: '/treasury/supply', body: { stockRaw: position.tNvdacWalletRaw } };
  return null;
}

export function startAutonomy(options: { api: string; token: string; enabled: boolean; supplyStock: boolean; intervalMs?: number }) {
  const status = { enabled: options.enabled, running: false, lastObservedAt: null as string | null, lastAction: null as string | null, lastError: null as string | null };
  let stopped = false;
  async function json(path: string, body?: unknown) {
    const response = await fetch(options.api + '/api' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', 'x-agent-token': options.token }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(40_000) });
    const result = await response.json() as any;
    if (!response.ok) throw new Error(result.error ?? 'Autonomy request failed.');
    return result;
  }
  async function tick() {
    if (stopped || !options.enabled || status.running) return;
    status.running = true;
    try {
      let blockedReason: string | null = null;
      const [health, position] = await Promise.all([json('/health'), json('/position')]);
      status.lastObservedAt = new Date().toISOString();
      if (health.mode !== 'testnet' || health.accountingHealthy !== true) throw new Error('Autonomy requires testnet mode and healthy durable accounting.');
      let action = planAutonomousAction(position, health, options);
      if (!health.mandateEnforced && action?.kind !== 'reconcile') throw new Error('Autonomy requires a verified onchain custody mandate.');
      if (action) {
        if (action.kind === 'allocate') {
          const quote = await json('/treasury/quote');
          const noExecutableAllocation = quote.repaymentUsdc === 0 && quote.stockAmountUsdc === 0;
          if (noExecutableAllocation && position.pendingStockUsdc > 0) {
            blockedReason = publicErrorMessage(quote.stock?.reason, 'Stock allocation is unavailable; stock remains pending.');
          }
          // A finite owner stock budget can leave allocation pending indefinitely.
          // Still supply already held stock when explicitly enabled and NAV is fresh.
          action = noExecutableAllocation
            ? planAutonomousAction({ ...position, pendingDebtRepaymentUsdc: 0, pendingStockUsdc: 0 }, health, options)
            : { ...action, body: { quoteId: quote.quoteId } };
        }
        if (action) {
          await json(action.path, action.body);
          status.lastAction = action.kind;
        }
      }
      status.lastError = blockedReason;
    } catch (error) { status.lastError = error instanceof Error ? error.message : 'Autonomy paused after an error.'; }
    finally { status.running = false; }
  }
  const timer = options.enabled ? setInterval(() => void tick(), Math.max(30_000, options.intervalMs ?? 60_000)) : null;
  return { status, tick, stop() { stopped = true; if (timer) clearInterval(timer); } };
}
