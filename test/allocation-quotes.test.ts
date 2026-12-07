import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AllocationQuotes } from '../apps/agent/src/allocation-quotes.ts';
const position = { debtUsdc: 10, collateralUsdc: 100, walletUsdc: 20, reserveUsdc: 2.5, pendingDebtRepaymentUsdc: 1.5, pendingStockUsdc: 1 };
const input = { position, repaymentUsdc: 1.5, stockAmountUsdc: 1, stock: { eligible: true, reason: '', stockRaw: '1000000' }, estimate: {} };
test('allocation authorization rejects missing, expired, changed and reused quotes', () => {
  let now = 0;
  const quotes = new AllocationQuotes(60_000, () => now);
  assert.throws(() => quotes.consume(undefined, position), /reviewed/);
  const expired = quotes.issue(input); now = 60_000;
  assert.throws(() => quotes.consume(expired.quoteId, position), /expired/);
  const changed = quotes.issue(input);
  assert.throws(() => quotes.consume(changed.quoteId, { ...position, pendingStockUsdc: 2 }), /changed/);
  const accepted = quotes.issue(input);
  accepted.stockAmountUsdc = 999;
  assert.equal(quotes.consume(accepted.quoteId, position).stockAmountUsdc, 1);
  assert.throws(() => quotes.consume(accepted.quoteId, position), /reviewed/);
});
