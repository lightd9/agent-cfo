import { test } from "node:test";
import assert from "node:assert/strict";
import { activityDays } from "../apps/web/lib/activity-chart.ts";
import type { LedgerEntry } from "../apps/web/lib/ledger-feed.ts";

const event = (id: string, type: string, amountUsdc: number, ts = "2026-12-07T12:00:00Z"): LedgerEntry => ({
  id, type, amountUsdc, ts, detail: "Recorded activity", txHash: null, mode: "testnet", execution: "onchain",
});
const options = { end: new Date("2026-12-08T12:00:00Z"), days: 7, timeZone: "Africa/Lagos" };

test("daily flows dedupe event IDs and include only revenue and completed debt repayments", () => {
  const sale = event("sale", "earn", 5);
  const days = activityDays([
    sale, sale, event("repay", "repay", .004), event("derisk", "risk", .003),
    ...["borrow", "supply", "buy", "spend", "policy"].map(type => event(type, type, 100)),
  ], options);
  const day = days.find(item => item.date === "2026-12-07")!;
  assert.equal(day.revenueUsdc, 5);
  assert.equal(day.revenueCount, 1);
  assert.equal(day.repaidUsdc, .007);
  assert.equal(day.repaymentCount, 2);
});

test("daily flows follow local midnight, inclusive calendar days and caller filters", () => {
  const days = activityDays([
    event("previous", "earn", 5, "2026-12-06T22:59:59Z"),
    event("local-midnight", "earn", 10, "2026-12-06T23:00:00Z"),
    event("last-day", "earn", 2, "2026-12-08T22:59:59Z"),
    event("future", "earn", 50, "2026-12-08T23:00:00Z"),
    event("invalid", "earn", 9, "invalid"), event("nan", "repay", NaN), event("negative", "repay", -1),
  ], options);
  assert.equal(days.length, 7);
  assert.equal(days[0].date, "2026-12-02");
  assert.equal(days.at(-1)!.date, "2026-12-08");
  assert.equal(days.find(item => item.date === "2026-12-06")!.revenueUsdc, 5);
  assert.equal(days.find(item => item.date === "2026-12-07")!.revenueUsdc, 10);
  assert.equal(days.at(-1)!.revenueUsdc, 2);
  assert.equal(days.reduce((sum, day) => sum + day.repaidUsdc, 0), 0);
  assert.equal(activityDays([], options).reduce((sum, day) => sum + day.revenueUsdc, 0), 0);
});

test("pagination marks missing history and the oldest day partial without inventing flow", () => {
  const days = activityDays([event("sale", "earn", 5)], {
    ...options, hasMore: true, oldestLoadedAt: "2026-12-07T12:00:00Z",
  });
  assert.equal(days.find(day => day.date === "2026-12-06")!.coverage, "unloaded");
  assert.equal(days.find(day => day.date === "2026-12-07")!.coverage, "partial");
  assert.equal(days.at(-1)!.coverage, "loaded");
  assert.equal(activityDays([], { ...options, hasMore: true }).every(day => day.coverage === "unloaded"), true);
});

test("calendar bins stay consecutive through daylight-saving boundaries", () => {
  const days = activityDays([], { end: new Date("2026-11-02T12:00:00Z"), days: 4, timeZone: "America/New_York" });
  assert.deepEqual(days.map(day => day.date), ["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"]);
});
