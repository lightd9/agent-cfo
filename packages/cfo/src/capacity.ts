import { CFO_POLICY } from '../../config/src/policy.ts';
export function borrowingCapacity(collateral: number, debt: number, liquidity: number | null, blocked: boolean, limits: { maxBorrowUsdc: number; maxAgentLtvBps: number } = { maxBorrowUsdc: CFO_POLICY.maxBorrowUsdc, maxAgentLtvBps: CFO_POLICY.maxAgentLtvBps }): number {
  if (blocked || liquidity === null || ![collateral, debt, liquidity].every(Number.isFinite) || collateral < 0 || debt < 0 || liquidity < 0) return 0;
  return Math.max(0, Math.floor(Math.min(Math.min(limits.maxBorrowUsdc, CFO_POLICY.maxBorrowUsdc) - debt, collateral * Math.min(limits.maxAgentLtvBps, CFO_POLICY.maxAgentLtvBps) / 10000 - debt, liquidity) * 100) / 100);
}
