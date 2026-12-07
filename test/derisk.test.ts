import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriskRepayment, isDeriskReview } from '../packages/cfo/src/derisk.ts';

test('de-risking honors a stricter owner target and exposes a bounded approval ceiling', () => {
  assert.deepEqual(deriskRepayment({ debtUsdc: 25, collateralUsdc: 100, maxAgentLtvBps: 1000 }), {
    targetLtvBps: 1000, repaymentUsdc: 15, maxRepaymentUsdc: 15.01,
  });
  assert.deepEqual(deriskRepayment({ debtUsdc: 25, collateralUsdc: 100 }), {
    targetLtvBps: 3000, repaymentUsdc: 0, maxRepaymentUsdc: 0,
  });
  assert.equal(deriskRepayment({ debtUsdc: 60, collateralUsdc: 100, maxAgentLtvBps: 9000 }).targetLtvBps, 3000);
});

test('atomic repayment clears fractional-cent and fractional-atomic target excess without rounding down', () => {
  assert.deepEqual(deriskRepayment({ debtUsdc: 30.000001, collateralUsdc: 100 }), {
    targetLtvBps: 3000, repaymentUsdc: 0.000001, maxRepaymentUsdc: 0.01,
  });
  const need = deriskRepayment({ debtUsdc: 0.000001, collateralUsdc: 0.000001 });
  assert.equal(need.repaymentUsdc, 0.000001, 'the target debt is below one atomic USDC unit');
  const interest = deriskRepayment({ debtUsdc: 30.004999, collateralUsdc: 100 });
  assert.equal(interest.repaymentUsdc, 0.004999);
  assert.equal(interest.maxRepaymentUsdc, 0.01);
});

test('review ceiling permits bounded interest but never a larger unreviewed spend', () => {
  const reviewed = deriskRepayment({ debtUsdc: 45, collateralUsdc: 100 });
  assert.equal(reviewed.maxRepaymentUsdc, 15.01);
  assert.ok(deriskRepayment({ debtUsdc: 45.00004, collateralUsdc: 100 }).repaymentUsdc <= reviewed.maxRepaymentUsdc);
  assert.ok(deriskRepayment({ debtUsdc: 45.010001, collateralUsdc: 100 }).repaymentUsdc > reviewed.maxRepaymentUsdc);
});

test('de-risk review rejects malformed limits and invalid financial observations', () => {
  for (const value of [undefined, {}, { maxRepaymentUsdc: -1, targetLtvBps: 3000 }, { maxRepaymentUsdc: 1.0000001, targetLtvBps: 3000 }, { maxRepaymentUsdc: Infinity, targetLtvBps: 3000 }, { maxRepaymentUsdc: 1, targetLtvBps: 0 }, { maxRepaymentUsdc: 1, targetLtvBps: 3001 }]) {
    assert.equal(isDeriskReview(value), false);
  }
  assert.equal(isDeriskReview({ targetLtvBps: 1000, maxRepaymentUsdc: 1.000001 }), true);
  for (const position of [
    { debtUsdc: NaN, collateralUsdc: 100 },
    { debtUsdc: 20, collateralUsdc: -100 },
    { debtUsdc: 20, collateralUsdc: Number.MAX_SAFE_INTEGER },
    { debtUsdc: 20, collateralUsdc: 100, maxAgentLtvBps: 0 },
  ]) assert.throws(() => deriskRepayment(position));
});
