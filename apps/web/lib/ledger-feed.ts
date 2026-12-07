export type LedgerEntry = {
  id: string; ts: string; type: string; amountUsdc: number; detail: string;
  txHash: string | null; mode: string; execution?: 'onchain' | 'accounting' | 'simulation';
};
export type LedgerPage = {
  ledger: LedgerEntry[];
  total: number;
  nextCursor: string | null;
  totals: { revenueUsdc: number; repaidUsdc: number };
};

/** Keep fetched history on refresh; new pages may overlap while events arrive. */
export function mergeLedgerEntries(current: LedgerEntry[], incoming: LedgerEntry[]): LedgerEntry[] {
  const entries = new Map(current.map(entry => [entry.id, entry]));
  for (const entry of incoming) entries.set(entry.id, entry);
  return Array.from(entries.values()).sort((a, b) => b.ts.localeCompare(a.ts) || b.id.localeCompare(a.id));
}

/** Fill a burst of new events up to the previously loaded history, so polling cannot leave a gap. */
export async function refreshLedgerHead(current: LedgerEntry[], request: (cursor: string | null) => Promise<LedgerPage>) {
  const page = await request(null);
  const known = new Set(current.map(entry => entry.id));
  const incoming = [...page.ledger];
  let tail = page;
  while (known.size && !incoming.some(entry => known.has(entry.id)) && tail.nextCursor) {
    tail = await request(tail.nextCursor);
    incoming.push(...tail.ledger);
  }
  const overlaps = incoming.some(entry => known.has(entry.id));
  return { page, incoming, restartCursor: !known.size || !overlaps, nextCursor: tail.nextCursor };
}
