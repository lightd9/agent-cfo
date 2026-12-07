import { test } from "node:test";
import assert from "node:assert/strict";
import { inDateRange } from "../apps/web/lib/activity-date.ts";

const zone = "Africa/Lagos";

test("activity filters use the displayed local calendar date across UTC midnight", () => {
  assert.equal(inDateRange("2026-12-05T23:30:00Z", "2026-12-06", "2026-12-06", zone), true);
  assert.equal(inDateRange("2026-12-05T22:59:59Z", "2026-12-06", "2026-12-06", zone), false);
  assert.equal(inDateRange("2026-12-05T23:30:00Z", "2026-12-06", "2026-12-06", "UTC"), false);
});

test("through dates include the entire final local day", () => {
  assert.equal(inDateRange("2026-12-06T22:59:59.999Z", "", "2026-12-06", zone), true);
  assert.equal(inDateRange("2026-12-06T23:00:00Z", "", "2026-12-06", zone), false);
  assert.equal(inDateRange("2026-12-05T23:00:00Z", "2026-12-06", "", zone), true);
  assert.equal(inDateRange("2026-12-05T22:59:59.999Z", "2026-12-06", "", zone), false);
});

test("empty bounds include valid timestamps and reversed ranges include none", () => {
  assert.equal(inDateRange("2026-12-05T23:30:00Z", "", "", zone), true);
  assert.equal(inDateRange("2026-12-05T23:30:00Z", "2026-12-07", "2026-12-05", zone), false);
  assert.equal(inDateRange("2026-12-05T23:30:00Z", "", ""), true);
});

test("invalid event timestamps never match activity filters", () => {
  for (const timestamp of ["", "not-a-timestamp", "2026-13-06T10:00:00Z"]) {
    assert.equal(inDateRange(timestamp, "", "", zone), false);
    assert.equal(inDateRange(timestamp, "2026-12-01", "2026-12-31", zone), false);
  }
});
