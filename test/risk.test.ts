import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLtvBps, stressTest } from '../packages/cfo/src/risk.ts';
import { canBorrowNow } from '../apps/agent/src/aave.ts';

test('debt with no collateral never reports a safe zero LTV', () => {
  assert.equal(computeLtvBps(10, 0), Infinity);
  const scenario = stressTest(200, 80, [100])[0];
  assert.equal(scenario.ltvUnbounded, true);
  assert.equal(scenario.healthFactor, 0);
  assert.equal(canBorrowNow({ currentLtvBps: 0, currentDebtUsdc: 0, newBorrowUsdc: 1, collateralUsdc: 0, isWeekend: false }).ok, false);
});

test('borrow mandate checks projected debt and weekend borrowing', () => {
  const position = { currentLtvBps: 3000, currentDebtUsdc: 60, newBorrowUsdc: 21, collateralUsdc: 200, isWeekend: false };
  assert.equal(canBorrowNow(position).ok, false);
  assert.equal(canBorrowNow({ ...position, newBorrowUsdc: 20 }).ok, true);
  assert.equal(canBorrowNow({ ...position, newBorrowUsdc: 1, isWeekend: true }).ok, false);
});
