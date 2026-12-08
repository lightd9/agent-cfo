"use client";

import {
  useTreasury,
  EXPLORER,
  usd,
  shortTx,
  fmtTime,
} from "./treasury-provider";
import { useEffect, useId, useRef, useState } from "react";
import { Card } from "../motion/card";
import {
  MorphPopover,
  MorphPopoverContent,
  MorphPopoverTrigger,
} from "../motion/popover-morph";
import styles from "./controls.module.css";
import ActivityCharts from "./activity-charts";
import ActivityEventDetails from "./activity-event-details";

export default function ActivityPanel() {
  const {
    ledger,
    ledgerTotal,
    ledgerCursor,
    ledgerLoading,
    ledgerError,
    loadMoreLedger,
    reloadLedger,
    connectionError,
    executionFilter,
    fromDate,
    toDate,
    search,
    visibleCount,
    lastSynced,
    totalEarned,
    totalRepaid,
    filteredLedger,
    setExecutionFilter,
    setFromDate,
    setToDate,
    setSearch,
    setVisibleCount,
  } = useTreasury();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState({ execution: executionFilter, from: fromDate, to: toDate, search });
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const filterId = useId();
  const filterCount = Number(executionFilter !== "all") + Number(!!fromDate) + Number(!!toDate) + Number(!!search.trim());
  const executionLabel = { all: "All entries", onchain: "Confirmed transactions", accounting: "Accounting entries", simulation: "Simulations" }[executionFilter] ?? "All entries";
  const changeFiltersOpen = (open: boolean) => {
    if (open) setDraft({ execution: executionFilter, from: fromDate, to: toDate, search });
    setFiltersOpen(open);
  };
  const clearFilters = () => {
    setExecutionFilter("all");
    setFromDate("");
    setToDate("");
    setSearch("");
    setDraft({ execution: "all", from: "", to: "", search: "" });
    setVisibleCount(30);
  };
  const closeFilters = () => {
    setFiltersOpen(false);
    filterTrigger.current?.focus();
  };
  const revealed = useRef("");
  useEffect(() => {
    const reveal = () => {
      const hash = window.location.hash;
      if (!hash.startsWith("#event-") || revealed.current === hash) return;
      let id: string;
      try {
        id = decodeURIComponent(hash.slice(7));
      } catch {
        return;
      }
      const index = ledger.findIndex((entry) => entry.id === id);
      if (index < 0) return;
      revealed.current = hash;
      setSearch("");
      setExecutionFilter("all");
      setFromDate("");
      setToDate("");
      setVisibleCount((count) => Math.max(count, index + 1));
      requestAnimationFrame(() =>
        document.getElementById(`event-${id}`)?.scrollIntoView(),
      );
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [
    ledger,
    setSearch,
    setExecutionFilter,
    setFromDate,
    setToDate,
    setVisibleCount,
  ]);

  return (
    <Card className="panel activity-panel" id="activity" role="region" aria-labelledby="activity-title">
      <div className="section-heading">
        <div>
          <span className="eyebrow">AUDIT TRAIL</span>
          <h2 id="activity-title">Activity history</h2>
        </div>
      </div>
      <ActivityCharts />
      <div className={styles.filterToolbar}>
        <div className={styles.filterSummary}>
          <strong>Recorded events</strong>
          <span>{executionLabel}{search.trim() ? ` · “${search.trim()}”` : ""}</span>
        </div>
        <div className={styles.filterActions}>
          {filterCount > 0 && <button type="button" className={styles.clearButton} onClick={clearFilters}>Clear all</button>}
          <MorphPopover open={filtersOpen} onOpenChange={changeFiltersOpen}>
            <MorphPopoverTrigger>
              <button ref={filterTrigger} type="button" className={styles.filterButton}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>
                Filter
                {filterCount > 0 && <span className={styles.filterCount}>{filterCount}<span className={styles.srOnly}> active filters</span></span>}
                <svg className={styles.chevron} data-open={filtersOpen} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </button>
            </MorphPopoverTrigger>
            <MorphPopoverContent align="end" className={styles.filterPopover}>
              <form onSubmit={(event) => {
                event.preventDefault();
                setExecutionFilter(draft.execution);
                setFromDate(draft.from);
                setToDate(draft.to);
                setSearch(draft.search);
                setVisibleCount(30);
                closeFilters();
              }}>
                <div className={styles.popoverHeader}>
                  <div><span className={styles.popoverEyebrow}>ACTIVITY HISTORY</span><h3>Filter events</h3></div>
                  <button type="button" className={styles.closeButton} onClick={closeFilters} aria-label="Close filters"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg></button>
                </div>
                <div className={styles.filterFields}>
                  <label htmlFor={`${filterId}-execution`}>Execution type
                    <select id={`${filterId}-execution`} value={draft.execution} onChange={(event) => setDraft({ ...draft, execution: event.target.value })}>
                      <option value="all">All entries</option>
                      <option value="onchain">Confirmed transactions</option>
                      <option value="accounting">Accounting entries</option>
                      <option value="simulation">Simulations</option>
                    </select>
                  </label>
                  <fieldset className={styles.dateFields}>
                    <legend>Date range</legend>
                    <label htmlFor={`${filterId}-from`}>From date<input id={`${filterId}-from`} type="date" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} /></label>
                    <label htmlFor={`${filterId}-through`}>Through date<input id={`${filterId}-through`} type="date" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} /></label>
                  </fieldset>
                  <label htmlFor={`${filterId}-search`}>Search event, transaction or execution type
                    <input id={`${filterId}-search`} type="search" placeholder="Search recorded activity…" value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} />
                  </label>
                  <p className={styles.filterHint}>Filters apply to loaded activity only. Dates and displayed times use your browser timezone.</p>
                </div>
                <div className={styles.popoverFooter}>
                  <button type="button" className={styles.clearButton} onClick={() => setDraft({ execution: "all", from: "", to: "", search: "" })}>Reset</button>
                  <button type="submit" className={styles.applyButton}>Apply filters <span aria-hidden="true">→</span></button>
                </div>
              </form>
            </MorphPopoverContent>
          </MorphPopover>
        </div>
      </div>
      <p className="activity-period">
        Period: {fromDate || "earliest loaded event"} through{" "}
        {toDate || "latest loaded event"} within loaded activity only · date
        filters and displayed times use your browser timezone.
      </p>
      <p className="activity-results" role="status">
        Showing {Math.min(visibleCount, filteredLedger.length)} of{" "}
        {filteredLedger.length} matching entries within {ledger.length} loaded of {ledgerTotal}
        {" "}recorded events. {ledgerCursor ? "Load older events to extend the search." : "All recorded events loaded."}
      </p>
      {filteredLedger.length > visibleCount && (
        <button
          className="button button-primary inline-button"
          onClick={() => setVisibleCount(visibleCount + 30)}
        >
          Show more loaded activity
        </button>
      )}
      {ledgerCursor && <button className="button inline-button" disabled={ledgerLoading} onClick={() => void loadMoreLedger()}>{ledgerLoading ? "Loading older activity…" : "Load older activity"}</button>}
      {ledgerError && <div role="alert"><p>{ledgerError}</p><button className="inline-button" disabled={ledgerLoading} onClick={() => void reloadLedger()}>Reload history from latest event</button></div>}
      {ledger.length > 0 && filteredLedger.length === 0 && (
        <p>No entries match these filters.</p>
      )}
      {!lastSynced && ledger.length === 0 ? (
        <p>
          {connectionError
            ? "Activity unavailable. Refresh the connection to retry."
            : "Loading activity…"}
        </p>
      ) : ledger.length === 0 ? (
        <div className="empty-state">
          <svg
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 4h14v16H5V4Z" />
            <path d="M9 8h6M9 12h6M9 16h3" />
          </svg>
          <strong>No activity yet</strong>
          <p>
            Your confirmed payments, repayments, allocations, and simulations
            will appear here.
          </p>
        </div>
      ) : (
        <div className="activity-table-wrap">
          <table className="activity-table">
            <thead>
              <tr>
                <th>EVENT</th>
                <th>AMOUNT</th>
                <th>DETAIL</th>
                <th>EXECUTION</th>
                <th>TRANSACTION</th>
                <th>TIME</th>
              </tr>
            </thead>
            <tbody>
              {filteredLedger.slice(0, visibleCount).map((entry) => (
                <tr key={entry.id} id={`event-${entry.id}`}>
                  <td>
                    <span className={`event-tag ${entry.type}`}>
                      {entry.type.replace(/[_-]/g, " ")}
                    </span>
                  </td>
                  <td className="numeric">{usd(entry.amountUsdc)}</td>
                  <td className="detail-cell">
                    <ActivityEventDetails entry={entry} ledger={ledger} />
                  </td>
                  <td>
                    <span
                      className={`execution-tag ${entry.execution ?? "accounting"}`}
                    >
                      {entry.execution ?? "accounting"}
                    </span>
                  </td>
                  <td>
                    {entry.txHash &&
                    /^0x[0-9a-fA-F]{64}$/.test(entry.txHash) ? (
                      <a
                        className="tx-link"
                        href={`${EXPLORER}/tx/${entry.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {shortTx(entry.txHash)} ↗
                      </a>
                    ) : entry.txHash ? (
                      <span className="sim-hash">Simulation</span>
                    ) : (
                      <span className="no-tx">No transaction</span>
                    )}
                  </td>
                  <td className="time-cell">{fmtTime(entry.ts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
