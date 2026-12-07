/** Compare an event against inclusive calendar dates in the browser's timezone. */
export function inDateRange(
  timestamp: string,
  fromDate: string,
  throughDate: string,
  timeZone?: string,
): boolean {
  const instant = new Date(timestamp);
  if (!Number.isFinite(instant.getTime())) return false;

  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  const date = `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
  return (!fromDate || date >= fromDate) && (!throughDate || date <= throughDate);
}
