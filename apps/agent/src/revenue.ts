// Agent CFO — Revenue splitter (x402 income -> reserve / repay / buy stock)
// Every $ of x402 revenue is split 50 / 30 / 20 by POLICY, not by the LLM.
// The operating reserve is sacred: the agent cannot invest it.

import { CFO_POLICY } from '../../../packages/config/src/policy.ts';

export type RevenueSplit = {
  revenueUsdc: number;
  toOperatingReserveUsdc: number;
  toDebtRepaymentUsdc: number;
  toBuyStockUsdc: number;
};

export function splitRevenue(revenueUsdc: number): RevenueSplit {
  const s = CFO_POLICY.revenueSplitBps;
  const toOperatingReserveUsdc = (revenueUsdc * s.operatingReserve) / 10000;
  const toDebtRepaymentUsdc = (revenueUsdc * s.debtRepayment) / 10000;
  const toBuyStockUsdc = (revenueUsdc * s.buyStock) / 10000;
  return { revenueUsdc, toOperatingReserveUsdc, toDebtRepaymentUsdc, toBuyStockUsdc };
}

// Example the Loom must show:
// $10 revenue -> $5.00 reserve, $3.00 repay, $2.00 buy NVDAc
// $5  revenue -> $2.50 reserve, $1.50 repay, $1.00 buy NVDAc
export const SPLIT_EXAMPLES = [splitRevenue(10), splitRevenue(5)];

// Spend guard: agent may only spend on compute/api, max $12 per spend,
// max $20/day, and never below the $20 operating-reserve floor.
export function canSpend(args: {
  amountUsdc: number;
  category: string;
  spentTodayUsdc: number;
  reserveUsdc: number;
}): { ok: boolean; reason: string } {
  if (!CFO_POLICY.allowedSpend.includes(args.category as never)) {
    return { ok: false, reason: `Category ${args.category} not allowed` };
  }
  if (args.amountUsdc > CFO_POLICY.maxSingleSpendUsdc) {
    return { ok: false, reason: `Exceeds max single spend $${CFO_POLICY.maxSingleSpendUsdc}` };
  }
  if (args.spentTodayUsdc + args.amountUsdc > CFO_POLICY.dailySpendCapUsdc) {
    return { ok: false, reason: 'Exceeds daily spend cap $20' };
  }
  if (args.reserveUsdc - args.amountUsdc < CFO_POLICY.operatingReserveFloorUsdc) {
    return { ok: false, reason: `Would breach reserve floor $${CFO_POLICY.operatingReserveFloorUsdc}` };
  }
  return { ok: true, reason: 'ok' };
}
