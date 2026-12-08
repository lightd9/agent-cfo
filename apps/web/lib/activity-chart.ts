import type { LedgerEntry } from "./ledger-feed";

export type ActivityDay = {
  date: string;
  revenueUsdc: number;
  repaidUsdc: number;
  revenueCount: number;
  repaymentCount: number;
  coverage: "loaded" | "partial" | "unloaded";
};

/** Calendar keys match the local dates displayed in activity filters. */
function calendarDate(instant: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone,
  }).formatToParts(instant);
  const part = (kind: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === kind)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Daily recorded flows, never a reconstruction of lifetime service counters. */
export function activityDays(
  entries: readonly LedgerEntry[],
  options: { end: Date; days: number; oldestLoadedAt?: string; hasMore?: boolean; timeZone?: string },
): ActivityDay[] {
  if (!Number.isFinite(options.end.getTime())) return [];
  const endDate = calendarDate(options.end, options.timeZone);
  const oldest = options.oldestLoadedAt ? new Date(options.oldestLoadedAt) : null;
  const oldestDay = oldest && Number.isFinite(oldest.getTime()) ? calendarDate(oldest, options.timeZone) : null;
  // UTC arithmetic advances calendar keys without DST's 23/25-hour-day problem.
  const cursor = new Date(`${endDate}T12:00:00Z`);
  cursor.setUTCDate(cursor.getUTCDate() - options.days + 1);
  const days: ActivityDay[] = [];
  for (let index = 0; index < options.days; index++) {
    const date = cursor.toISOString().slice(0, 10);
    const coverage = options.hasMore
      ? !oldestDay || date < oldestDay ? "unloaded" : date === oldestDay ? "partial" : "loaded"
      : "loaded";
    days.push({ date, revenueUsdc: 0, repaidUsdc: 0, revenueCount: 0, repaymentCount: 0, coverage });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const byDate = new Map(days.map(day => [day.date, day]));
  // The feed already merges pages by ID; keep the same guarantee for callers.
  const unique = new Map(entries.map(entry => [entry.id, entry]));
  for (const entry of unique.values()) {
    const instant = new Date(entry.ts);
    if (!Number.isFinite(instant.getTime()) || !Number.isFinite(entry.amountUsdc) || entry.amountUsdc < 0) continue;
    const day = byDate.get(calendarDate(instant, options.timeZone));
    if (!day) continue;
    if (entry.type === "earn") {
      day.revenueUsdc += entry.amountUsdc;
      day.revenueCount++;
    } else if (entry.type === "repay" || entry.type === "risk") {
      day.repaidUsdc += entry.amountUsdc;
      day.repaymentCount++;
    }
  }
  return days;
}
