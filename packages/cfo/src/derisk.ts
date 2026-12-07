import { CFO_POLICY } from '../../config/src/policy.ts';

export type DeriskPosition = { debtUsdc: number; collateralUsdc: number; maxAgentLtvBps?: number };
export type DeriskReview = { targetLtvBps: number; maxRepaymentUsdc: number };

function atomicUsdc(amount: number): bigint {
  const atomic = Math.round(amount * 1e6);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(atomic)) {
    throw new Error('A finite nonnegative USDC position within exact atomic precision is required.');
  }
  return BigInt(atomic);
}

/** Match the hub's six-decimal valuation and round repayment toward solvency. */
export function deriskRepayment(position: DeriskPosition): DeriskReview & { repaymentUsdc: number } {
  const ownerLimit = position.maxAgentLtvBps ?? CFO_POLICY.maxAgentLtvBps;
  if (!Number.isInteger(ownerLimit) || ownerLimit <= 0) throw new Error('A positive whole-basis-point owner LTV limit is required.');
  const targetLtvBps = Math.min(CFO_POLICY.weekendTargetLtvBps, ownerLimit);
  const debt = atomicUsdc(position.debtUsdc);
  const targetDebt = atomicUsdc(position.collateralUsdc) * BigInt(targetLtvBps) / BigInt(10000);
  const repayment = debt > targetDebt ? debt - targetDebt : BigInt(0);
  // A visible cent-rounded ceiling absorbs a bounded interest increment during
  // review. This authorizes a maximum; execution still uses the actual need.
  const maximum = repayment > BigInt(0) ? (repayment + BigInt(40) + BigInt(9999)) / BigInt(10000) * BigInt(10000) : BigInt(0);
  return { targetLtvBps, repaymentUsdc: Number(repayment) / 1e6, maxRepaymentUsdc: Number(maximum) / 1e6 };
}

export function isDeriskReview(value: unknown): value is DeriskReview {
  if (!value || typeof value !== 'object') return false;
  const review = value as DeriskReview;
  return Number.isInteger(review.targetLtvBps) && review.targetLtvBps > 0
    && review.targetLtvBps <= CFO_POLICY.weekendTargetLtvBps
    && typeof review.maxRepaymentUsdc === 'number' && Number.isFinite(review.maxRepaymentUsdc)
    && review.maxRepaymentUsdc >= 0 && Number.isSafeInteger(Math.round(review.maxRepaymentUsdc * 1e6))
    && Math.round(review.maxRepaymentUsdc * 1e6) / 1e6 === review.maxRepaymentUsdc;
}
