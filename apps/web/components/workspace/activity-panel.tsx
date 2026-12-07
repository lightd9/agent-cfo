"use client";

import {
  useTreasury,
  EXPLORER,
  usd,
  shortTx,
  fmtTime,
} from "./treasury-provider";
import { useEffect, useRef } from "react";

export default function ActivityPanel() {
  const {
    ledger,
    ledgerTotal,
    ledgerCursor,
    ledgerLoading,
    ledgerError,
    loadMoreLedger,
    reloadLedger,
    status,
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
    <section className="panel activity-panel" id="activity">
      <div className="section-heading">
        <div>
          <span className="eyebrow">AUDIT TRAIL</span>
          <h2>Activity history</h2>
        </div>
      </div>
      <dl className="activity-total">
        <div>
          <dt>Revenue received · all time</dt>
          <dd>{usd(lastSynced ? totalEarned : null)}</dd>
        </div>
        <div>
          <dt>Debt repaid · all time</dt>
          <dd>{usd(lastSynced ? totalRepaid : null)}</dd>
        </div>
      </dl>
      <p className="panel-note">
        {lastSynced
          ? "Revenue and repayments use the service’s all-time counters, before pagination and filters."
          : "The reporting window is awaiting synchronization."}
      </p>
      <div className="activity-controls">
        <h3>Filter history</h3>
        <div className="activity-filters">
          <label>
            Execution
            <select
              value={executionFilter}
              onChange={(event) => {
                setExecutionFilter(event.target.value);
                setVisibleCount(30);
              }}
            >
              <option value="all">All entries</option>
              <option value="onchain">Confirmed transactions</option>
              <option value="accounting">Accounting entries</option>
              <option value="simulation">Simulations</option>
            </select>
          </label>
          <label>
            From date
            <input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label>
            Through date
            <input
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
        </div>
        <p className="activity-period">
          Period: {fromDate || "earliest loaded event"} through{" "}
          {toDate || "latest loaded event"} within loaded activity only · date
          filters and displayed times use your browser timezone.
        </p>
        <label className="activity-search">
          Search event, transaction or execution type
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setVisibleCount(30);
            }}
          />
        </label>
      </div>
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
                    <details>
                      <summary>{entry.detail.slice(0, 75)}</summary>
                      <p>{entry.detail}</p>
                      <p>
                        Event {entry.id} · {entry.ts}
                      </p>
                      {entry.txHash && (
                        <p>
                          Related recorded events:{" "}
                          {ledger
                            .filter(
                              (related) =>
                                related.id !== entry.id &&
                                related.txHash === entry.txHash,
                            )
                            .map((related) => (
                              <a key={related.id} href={`#event-${related.id}`}>
                                {related.type} ({related.id}){" "}
                              </a>
                            ))}
                          . Shared transaction references only; chronological
                          proximity does not establish payment linkage.
                        </p>
                      )}
                      <a href={`#event-${entry.id}`}>Event reference</a>
                    </details>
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
    </section>
  );
}
