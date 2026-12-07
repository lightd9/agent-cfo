import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reviewExecutionReason,
  sameAllocationPosition,
} from "../apps/web/lib/transaction-review.ts";
const position = {
  collateralUsdc: 200,
  debtUsdc: 40,
  walletUsdc: 50,
  reserveUsdc: 20,
  borrowCapacityUsdc: 30,
  pendingDebtRepaymentUsdc: 5,
  pendingStockUsdc: 4,
};
const context = {
  actionReason: "",
  isTestnet: true,
  position,
  allocationQuoteReady: true,
  allocationQuoteExpired: false,
  allocationQuoteChanged: false,
};
const borrow = {
  label: "Borrow $20",
  path: "/borrow",
  body: { amountUsdc: 20 },
};
test("confirmation revalidates mode, borrowing feed policy and capacity", () => {
  assert.equal(reviewExecutionReason(borrow, context), "");
  assert.match(
    reviewExecutionReason(borrow, { ...context, isTestnet: false }),
    /testnet/,
  );
  assert.match(
    reviewExecutionReason(borrow, {
      ...context,
      position: { ...position, weekendFreeze: true },
    }),
    /frozen/,
  );
  assert.match(
    reviewExecutionReason(borrow, {
      ...context,
      position: { ...position, mirroredFeedStale: true },
    }),
    /valuation/,
  );
  assert.match(
    reviewExecutionReason(borrow, {
      ...context,
      position: { ...position, borrowCapacityUsdc: 10 },
    }),
    /capacity/,
  );
  assert.match(
    reviewExecutionReason(borrow, {
      ...context,
      position: { ...position, collateralUsdc: 100 },
    }),
    /capacity/,
  );
  assert.match(
    reviewExecutionReason(borrow, {
      ...context,
      actionReason: "Unresolved transaction",
    }),
    /Unresolved/,
  );
});
test("confirmation preserves repayment reserve and de-risk funding constraints", () => {
  const repay = { label: "Repay", path: "/repay", body: { amountUsdc: 30 } };
  assert.equal(reviewExecutionReason(repay, context), "");
  assert.match(
    reviewExecutionReason(repay, {
      ...context,
      position: { ...position, walletUsdc: 49 },
    }),
    /reserve/,
  );
  assert.match(
    reviewExecutionReason(repay, {
      ...context,
      position: { ...position, debtUsdc: 29 },
    }),
    /debt/,
  );
  assert.match(
    reviewExecutionReason(repay, {
      ...context,
      position: { ...position, walletUsdc: null },
    }),
    /reserve/,
  );
  assert.match(
    reviewExecutionReason(
      { label: "De-risk", path: "/friday-derisk", body: { maxRepaymentUsdc: 35.01, targetLtvBps: 3000 } },
      { ...context, position: { ...position, debtUsdc: 95 } },
    ),
    /Insufficient/,
  );
});
test("allocation rejects expired or changed snapshots and recipient mismatch", () => {
  const allocate = { label: "Allocate", path: "/treasury/allocate" };
  assert.equal(reviewExecutionReason(allocate, context), "");
  assert.match(
    reviewExecutionReason(allocate, {
      ...context,
      allocationQuoteReady: false,
    }),
    /unavailable/,
  );
  assert.match(
    reviewExecutionReason(allocate, {
      ...context,
      allocationQuoteExpired: true,
    }),
    /expired/,
  );
  assert.match(
    reviewExecutionReason(allocate, {
      ...context,
      allocationQuoteChanged: true,
    }),
    /balances changed/,
  );
  assert.match(
    reviewExecutionReason(allocate, { ...context, payToMatchesAgent: false }),
    /wallet differs/,
  );
  assert.equal(
    sameAllocationPosition(position, { ...position, borrowCapacityUsdc: 10 }),
    true,
  );
  for (const field of [
    "debtUsdc",
    "collateralUsdc",
    "walletUsdc",
    "reserveUsdc",
    "pendingDebtRepaymentUsdc",
    "pendingStockUsdc",
  ] as const)
    assert.equal(
      sameAllocationPosition(position, {
        ...position,
        [field]: position[field] + 1,
      }),
      false,
      field,
    );
});
