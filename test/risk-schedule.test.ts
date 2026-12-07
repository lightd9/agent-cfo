import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easternTimeParts, isFeedStale, isWeekendDeriskWindow, isWeekendFreeze } from '../packages/cfo/src/risk.ts';

test('Eastern NAV freeze boundaries in standard and daylight saving time', () => {
  for (const [instant, frozen] of [
    ['2026-12-05T00:59:59Z', false], ['2026-12-05T01:00:00Z', true],
    ['2026-12-07T00:59:59Z', true], ['2026-12-07T01:00:00Z', false],
    ['2026-07-03T23:59:59Z', false], ['2026-07-04T00:00:00Z', true],
    ['2026-07-05T23:59:59Z', true], ['2026-07-06T00:00:00Z', false],
    // DST starts and ends during a frozen weekend, moving Sunday's reopening.
    ['2026-03-07T01:00:00Z', true], ['2026-03-08T23:59:59Z', true],
    ['2026-03-09T00:00:00Z', false], ['2026-11-01T23:59:59Z', true],
    ['2026-11-02T00:59:59Z', true], ['2026-11-02T01:00:00Z', false],
  ] as const) assert.equal(isWeekendFreeze(new Date(instant)), frozen, instant);
});

test('Friday de-risk deadline stays at 18:00 UTC through both Eastern offsets', () => {
  for (const friday of ['2026-07-03', '2026-12-04']) {
    assert.equal(isWeekendDeriskWindow(new Date(`${friday}T17:59:59Z`)), false);
    assert.equal(isWeekendDeriskWindow(new Date(`${friday}T18:00:00Z`)), true);
  }
  assert.equal(isWeekendDeriskWindow(new Date('2026-12-07T00:59:59Z')), true);
  assert.equal(isWeekendDeriskWindow(new Date('2026-12-05T00:00:00Z')), true);
  assert.equal(isWeekendDeriskWindow(new Date('2026-12-07T01:00:00Z')), false);
  assert.equal(isWeekendDeriskWindow(new Date('2026-07-06T00:00:00Z')), false);
});

test('timezone conversion follows the repeated/missing DST hour', () => {
  assert.deepEqual(easternTimeParts(new Date('2026-03-08T06:59:59Z')), { day: 0, hour: 1, minute: 59, second: 59 });
  assert.deepEqual(easternTimeParts(new Date('2026-03-08T07:00:00Z')), { day: 0, hour: 3, minute: 0, second: 0 });
  assert.equal(easternTimeParts(new Date('2026-11-01T05:30:00Z')).hour, 1);
  assert.equal(easternTimeParts(new Date('2026-11-01T06:30:00Z')).hour, 1);
  assert.throws(() => isWeekendFreeze(new Date(NaN)), /Invalid schedule date/);
});

test('invalid and future feed timestamps fail freshness checks', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  assert.equal(isFeedStale(new Date(now.getTime() + 1), now), true);
  assert.equal(isFeedStale(new Date(NaN), now), true);
  assert.equal(isFeedStale(now, new Date(NaN)), true);
  assert.equal(isFeedStale(now, now, -1), true);
  assert.equal(isFeedStale(new Date(now.getTime() - 1000), now, 1000), false);
  assert.equal(isFeedStale(new Date(now.getTime() - 1001), now, 1000), true);
});
