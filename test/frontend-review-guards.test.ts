import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mandateExecutionReason, matchesReviewedRequest, reviewedExecutionBody, reviewExecutionReason, sameAllocationPosition } from '../apps/web/lib/transaction-review.ts';
import { mergeLedgerEntries, refreshLedgerHead, type LedgerEntry, type LedgerPage } from '../apps/web/lib/ledger-feed.ts';
import { deriskRepayment } from '../packages/cfo/src/derisk.ts';

test('allocation submission references the server quote without changing the reviewed request', () => {
  const review = { label: 'Allocate', path: '/treasury/allocate', body: {} };
  const quote = { quoteId: 'reviewed-snapshot', expiresAt: '2030-01-01T00:01:00.000Z' };
  assert.deepEqual(reviewedExecutionBody(review, quote, Date.parse('2030-01-01T00:00:00Z')), { quoteId: quote.quoteId });
  assert.deepEqual(review.body, {});
  assert.equal(matchesReviewedRequest(review, { ...review, body: {} }), true);
  assert.equal(matchesReviewedRequest(review, { ...review, body: { quoteId: quote.quoteId } }), false);
  assert.throws(() => reviewedExecutionBody(review, quote, Date.parse(quote.expiresAt)), /expired/);
  assert.throws(() => reviewedExecutionBody(review, null), /unavailable/);
  const repayment = { label: 'Repay', path: '/repay', body: { amountUsdc: 5 } };
  assert.deepEqual(reviewedExecutionBody(repayment, null), repayment.body);
});

test('a fresh feed cannot bypass the weekend borrow pause and either gate invalidates a quote', () => {
  const position = { collateralUsdc: 100, debtUsdc: 10, reserveUsdc: 5, walletUsdc: 20, borrowCapacityUsdc: 10 };
  const context = { actionReason: '', isTestnet: true, position: { ...position, weekendFreeze: false, weekendBorrowPaused: true, mirroredFeedStale: false }, allocationQuoteReady: true, allocationQuoteExpired: false, allocationQuoteChanged: false };
  assert.match(reviewExecutionReason({ label: 'Borrow', path: '/borrow', body: { amountUsdc: 1 } }, context), /weekend/);
  assert.equal(reviewExecutionReason({ label: 'Repay', path: '/repay', body: { amountUsdc: 1 } }, context), '');
  assert.equal(sameAllocationPosition(position, context.position), false);
  assert.equal(sameAllocationPosition(position, { ...position, weekendFreeze: true }), false);
});

test('quoted spending stays reviewable through bounded interest accrual and rejects other debt changes', () => {
  const quoted = { collateralUsdc: 200, debtUsdc: 100, reserveUsdc: 20, walletUsdc: 50 };
  assert.equal(sameAllocationPosition(quoted, { ...quoted, debtUsdc: 100.00001 }), true);
  assert.equal(sameAllocationPosition(quoted, { ...quoted, debtUsdc: 100.00005 }), false);
  assert.equal(sameAllocationPosition(quoted, { ...quoted, debtUsdc: 99.99999 }), false);
});

test('a tighter verified vault debt/LTV ceiling and borrowing feed freshness govern review', () => {
  const position = { collateralUsdc: 100, debtUsdc: 20, reserveUsdc: 5, borrowCapacityUsdc: 20, maxAgentLtvBps: 2500, maxBorrowUsdc: 24 };
  const context = { actionReason: '', isTestnet: true, position, allocationQuoteReady: false, allocationQuoteExpired: false, allocationQuoteChanged: false };
  const borrow = { label: 'Borrow', path: '/borrow', body: { amountUsdc: 5 } };
  assert.match(reviewExecutionReason(borrow, context), /capacity/);
  assert.match(reviewExecutionReason(borrow, { ...context, position: { ...position, maxBorrowUsdc: 500, borrowingFeedStale: true } }), /valuation/);
  assert.equal(reviewExecutionReason({ ...borrow, body: { amountUsdc: 4 } }, context), '');
});

test('resuming borrowing requires explicit pause, reopened market, fresh NAV and mandate LTV', () => {
  const position = { collateralUsdc: 100, debtUsdc: 30, reserveUsdc: 5, weekendBorrowPaused: true, weekendFreeze: false, weekendDeriskWindow: false, mirroredFeedStale: false };
  const context = { actionReason: '', isTestnet: true, position, allocationQuoteReady: false, allocationQuoteExpired: false, allocationQuoteChanged: false };
  const resume = { label: 'Resume', path: '/borrowing/resume', body: {} };
  assert.equal(reviewExecutionReason(resume, context), '');
  for (const flag of ['weekendFreeze', 'weekendDeriskWindow', 'mirroredFeedStale'] as const) {
    assert.ok(reviewExecutionReason(resume, { ...context, position: { ...position, [flag]: true } }), flag);
  }
  assert.match(reviewExecutionReason(resume, { ...context, position: { ...position, debtUsdc: 41 } }), /40%/);
  assert.match(reviewExecutionReason(resume, { ...context, position: { ...position, weekendBorrowPaused: false } }), /already resumed/);
  assert.match(reviewExecutionReason(resume, { ...context, position: { ...position, vaultBorrowPaused: true } }), /owner/);
});

test('stock supply preserves integer raw units beyond JS safe integers and rechecks holdings and valuation', () => {
  const position = { collateralUsdc: 100, debtUsdc: 20, reserveUsdc: 5, tNvdacWalletRaw: '123456789012345678901', tNvdacWalletValueUsdc: 1500, mirroredFeedStale: false };
  const context = { actionReason: '', isTestnet: true, position, allocationQuoteReady: false, allocationQuoteExpired: false, allocationQuoteChanged: false };
  const supply = { label: 'Supply', path: '/treasury/supply', body: { stockRaw: position.tNvdacWalletRaw } };
  assert.equal(reviewExecutionReason(supply, context), '');
  assert.deepEqual(reviewedExecutionBody(supply), supply.body);
  assert.match(reviewExecutionReason(supply, { ...context, position: { ...position, tNvdacWalletRaw: '123456789012345678900' } }), /exceeds/);
  assert.match(reviewExecutionReason(supply, { ...context, position: { ...position, mirroredFeedStale: true } }), /fresh/);
  assert.match(reviewExecutionReason(supply, { ...context, position: { ...position, tNvdacWalletValueUsdc: 0 } }), /positive/);
  assert.match(reviewExecutionReason({ ...supply, body: { stockRaw: '1.2' } }, context), /raw/);
});

test('unverified vaults and execution-disabled services cannot enable treasury actions', () => {
  assert.match(mandateExecutionReason({ executionReady: false, treasuryAddress: null, mandateEnforced: false }), /verified treasury vault/);
  assert.match(mandateExecutionReason({ executionReady: true, treasuryAddress: '0xvault', mandateEnforced: false }), /not been verified/);
  assert.equal(mandateExecutionReason({ mandateError: 'Vault operator mismatch' }), 'Vault operator mismatch');
  assert.equal(mandateExecutionReason({ executionReady: true, treasuryAddress: '0xvault', mandateEnforced: true }), '');
  assert.equal(mandateExecutionReason({ executionReady: true, treasuryAddress: null, mandateEnforced: false }), '');
});

test('de-risk review freezes the owner target and visible maximum while rechecking current funding', () => {
  const position = { collateralUsdc: 100, debtUsdc: 25, reserveUsdc: 20, walletUsdc: 40, maxAgentLtvBps: 1000 };
  const expected = deriskRepayment(position);
  const review = { label: 'De-risk', path: '/friday-derisk', body: { targetLtvBps: expected.targetLtvBps, maxRepaymentUsdc: expected.maxRepaymentUsdc } };
  const context = { actionReason: '', isTestnet: true, position, allocationQuoteReady: false, allocationQuoteExpired: false, allocationQuoteChanged: false };
  assert.deepEqual(reviewedExecutionBody(review), { targetLtvBps: 1000, maxRepaymentUsdc: 15.01 });
  assert.equal(reviewExecutionReason(review, context), '');
  assert.equal(reviewExecutionReason(review, { ...context, position: { ...position, debtUsdc: 25.00004 } }), '');
  assert.match(reviewExecutionReason(review, { ...context, position: { ...position, maxAgentLtvBps: 2000 } }), /target changed/);
  assert.match(reviewExecutionReason(review, { ...context, position: { ...position, debtUsdc: 25.010001 } }), /reviewed maximum/);
  assert.match(reviewExecutionReason(review, { ...context, position: { ...position, walletUsdc: 34.999999 } }), /Insufficient/);
  assert.match(reviewExecutionReason({ ...review, body: {} }, context), /Review the repayment limit/);
});

test('overlapping ledger pages and refreshes preserve old history with one entry per event', () => {
  const event = (id: string, day: number, detail = id): LedgerEntry => ({ id, ts: `2026-01-${String(day).padStart(2, '0')}T00:00:00Z`, type: 'earn', amountUsdc: 5, detail, txHash: null, mode: 'simulation' });
  const first = [event('new', 3), event('middle', 2)];
  const older = mergeLedgerEntries(first, [event('middle', 2), event('old', 1)]);
  const refreshed = mergeLedgerEntries(older, [event('newest', 4), event('new', 3, 'refreshed detail')]);
  assert.deepEqual(refreshed.map(e => e.id), ['newest', 'new', 'middle', 'old']);
  assert.equal(refreshed[1].detail, 'refreshed detail');
  assert.equal(first.length, 2);
});

test('refresh fills a burst spanning multiple pages until it reaches existing history', async () => {
  const event = (id: string): LedgerEntry => ({ id, ts: '2026-01-01T00:00:00Z', type: 'earn', amountUsdc: 5, detail: id, txHash: null, mode: 'simulation' });
  const pages: Record<string, LedgerPage> = {
    head: { ledger: [event('new3'), event('new2')], total: 5, nextCursor: 'new2', totals: { revenueUsdc: 25, repaidUsdc: 0 } },
    new2: { ledger: [event('new1'), event('existing')], total: 5, nextCursor: 'existing', totals: { revenueUsdc: 25, repaidUsdc: 0 } },
  };
  const requested: (string | null)[] = [];
  const result = await refreshLedgerHead([event('existing'), event('old')], async cursor => { requested.push(cursor); return pages[cursor ?? 'head']; });
  assert.deepEqual(requested, [null, 'new2']);
  assert.deepEqual(result.incoming.map(e => e.id), ['new3', 'new2', 'new1', 'existing']);
  assert.equal(result.restartCursor, false);
  const first = await refreshLedgerHead([], async () => pages.head);
  assert.equal(first.restartCursor, true);
  assert.equal(first.nextCursor, 'new2');
});
