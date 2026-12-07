'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { inDateRange } from '../../lib/activity-date';
import { mergeLedgerEntries, refreshLedgerHead, type LedgerEntry, type LedgerPage } from '../../lib/ledger-feed';
import { call } from '../../lib/treasury-service';

/** Activity pagination and view state are independent of treasury transaction reviews. */
export function useLedger() {
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [ledgerTotal, setLedgerTotal] = useState(0);
  const [ledgerTotals, setLedgerTotals] = useState<LedgerPage['totals'] | null>(null);
  const [ledgerCursor, setLedgerCursor] = useState<string | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState('');
  const [executionFilter, setExecutionFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(30);
  const cursor = useRef<string | null>(null);
  const initialized = useRef(false);
  const loading = useRef(false);
  const loadedEntries = useRef<LedgerEntry[]>([]);
  useEffect(() => { loadedEntries.current = ledger; }, [ledger]);

  const refreshLedger = useCallback(async () => {
    const head = await refreshLedgerHead(loadedEntries.current, next => call(`/ledger?limit=50${next ? `&cursor=${encodeURIComponent(next)}` : ''}`));
    const { page } = head;
    setLedger(current => mergeLedgerEntries(head.restartCursor ? [] : current, head.incoming));
    setLedgerTotal(page.total); setLedgerTotals(page.totals); setLedgerError('');
    if (!initialized.current || head.restartCursor) {
      initialized.current = true;
      cursor.current = head.nextCursor;
      setLedgerCursor(head.nextCursor);
    }
  }, []);

  const reloadLedger = useCallback(async () => {
    if (loading.current) return;
    loading.current = true; setLedgerLoading(true); setLedgerError('');
    try {
      const page: LedgerPage = await call('/ledger?limit=50');
      setLedger(page.ledger); setLedgerTotal(page.total); setLedgerTotals(page.totals);
      cursor.current = page.nextCursor; setLedgerCursor(page.nextCursor);
      initialized.current = true; setVisibleCount(30);
    } catch (cause) {
      setLedgerError(cause instanceof Error ? cause.message : 'Activity could not be reloaded. Retry to continue.');
    } finally { loading.current = false; setLedgerLoading(false); }
  }, []);

  const loadMoreLedger = useCallback(async () => {
    if (!cursor.current || loading.current) return;
    loading.current = true; setLedgerLoading(true); setLedgerError('');
    try {
      const page: LedgerPage = await call(`/ledger?limit=50&cursor=${encodeURIComponent(cursor.current)}`);
      setLedger(current => mergeLedgerEntries(current, page.ledger));
      setLedgerTotal(page.total); setLedgerTotals(page.totals);
      cursor.current = page.nextCursor; setLedgerCursor(page.nextCursor);
      setVisibleCount(count => count + page.ledger.length);
    } catch (cause) {
      setLedgerError(cause instanceof Error ? cause.message : 'Older activity could not be loaded. Retry to continue.');
    } finally { loading.current = false; setLedgerLoading(false); }
  }, []);

  const filteredLedger = useMemo(() => ledger.filter(entry =>
    (executionFilter === 'all' || (entry.execution ?? 'accounting') === executionFilter)
    && inDateRange(entry.ts, fromDate, toDate)
    && `${entry.type} ${entry.detail} ${entry.txHash ?? ''} ${entry.execution}`.toLowerCase().includes(search.toLowerCase())),
  [ledger, executionFilter, fromDate, toDate, search]);

  return { ledger, ledgerTotal, ledgerTotals, ledgerCursor, ledgerLoading, ledgerError,
    executionFilter, fromDate, toDate, search, visibleCount, filteredLedger,
    refreshLedger, loadMoreLedger, reloadLedger, setExecutionFilter, setFromDate, setToDate, setSearch, setVisibleCount };
}
