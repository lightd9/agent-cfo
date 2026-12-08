"use client";

import { useId, useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { activityDays, type ActivityDay } from "../../lib/activity-chart";
import { useTreasury, usd } from "./treasury-provider";
import styles from "./activity-charts.module.css";

function displayDate(date: string, full = false) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric", month: full ? "long" : "short", ...(full ? { year: "numeric" } : {}),
  });
}

function DailyChart({ days, kind, ready }: { days: ActivityDay[]; kind: "revenue" | "repayment"; ready: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const id = useId();
  const value = (day: ActivityDay) => kind === "revenue" ? day.revenueUsdc : day.repaidUsdc;
  const max = Math.max(...days.map(value), .01);
  const selected = active === null ? null : days[Math.min(active, days.length - 1)];
  const label = kind === "revenue" ? "Revenue" : "Debt repayments";
  const readout = selected
    ? `${displayDate(selected.date, true)}: ${selected.coverage === "unloaded" ? "Older history not loaded" : `${usd(value(selected))}${selected.coverage === "partial" ? ", partial day" : ""}`}`
    : "Hover or tap a bar to explore. Use arrow keys when focused.";
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setActive(Math.max(0, Math.min(days.length - 1, Math.floor((event.clientX - rect.left) / rect.width * days.length))));
  };

  return (
    <div className={styles.chartWrap}>
      <div
        className={styles.plot}
        role="group"
        tabIndex={ready && days.length ? 0 : -1}
        aria-label={`${label} daily chart, last ${days.length} days. Use left and right arrow keys to explore.`}
        aria-describedby={`${id}-value`}
        data-series={kind}
        onPointerMove={ready ? pick : undefined}
        onPointerDown={ready ? pick : undefined}
        onPointerLeave={() => { if (!focused) setActive(null); }}
        onFocus={() => { setFocused(true); setActive(days.length - 1); }}
        onBlur={() => { setFocused(false); setActive(null); }}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(event.key)) return;
          event.preventDefault();
          if (event.key === "Escape") setActive(null);
          else if (event.key === "Home") setActive(0);
          else if (event.key === "End") setActive(days.length - 1);
          else setActive(index => Math.max(0, Math.min(days.length - 1, (index ?? days.length - 1) + (event.key === "ArrowRight" ? 1 : -1))));
        }}
      >
        <div className={styles.gridLines} aria-hidden="true"><i /><i /><i /></div>
        {selected && (
          <div className={styles.readout} aria-hidden="true" style={{ left: `${Math.max(24, Math.min(76, ((active ?? 0) + .5) / days.length * 100))}%` }}>
            <span>{displayDate(selected.date)}</span>
            <strong>{selected.coverage === "unloaded" ? "Not loaded" : usd(value(selected))}</strong>
            {selected.coverage === "partial" && <small>Partial day</small>}
          </div>
        )}
        <div className={styles.bars} aria-hidden="true">
          {days.map((day, index) => (
            <span key={day.date} className={styles.barSlot} data-active={active === index} data-coverage={day.coverage}>
              <i style={{ "--bar-scale": Math.max(value(day) / max, .015) } as CSSProperties} data-empty={value(day) === 0} />
            </span>
          ))}
        </div>
        {!ready && <span className={styles.emptyChart}>Awaiting activity</span>}
      </div>
      <span id={`${id}-value`} className={styles.srOnly} role="status" aria-live="polite">{readout}</span>
      <div className={styles.axis} aria-hidden="true">
        <span>{days[0] ? displayDate(days[0].date) : "—"}</span>
        <span>{days.at(-1) ? displayDate(days.at(-1)!.date) : "—"}</span>
      </div>
    </div>
  );
}

export default function ActivityCharts() {
  const { ledger, filteredLedger, ledgerCursor, ledgerError, connectionError, lastSynced, totalEarned, totalRepaid } = useTreasury();
  const [period, setPeriod] = useState(30);
  const oldestLoadedAt = ledger.at(-1)?.ts;
  const days = useMemo(() => activityDays(filteredLedger, {
    end: lastSynced ?? new Date(), days: period, oldestLoadedAt, hasMore: !!ledgerCursor,
  }), [filteredLedger, lastSynced, period, oldestLoadedAt, ledgerCursor]);
  const ready = !!lastSynced || ledger.length > 0;

  return (
    <section className={styles.summary} aria-label="Cash activity charts">
      <div className={styles.toolbar}>
        <span className={styles.legend}><i aria-hidden="true" />Daily cash activity</span>
        <label className={styles.period}>
          <span className={styles.srOnly}>Chart period</span>
          <select value={period} onChange={event => setPeriod(Number(event.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </label>
      </div>
      <dl className={styles.cards}>
        <div className={styles.metricCard}>
          <dt>Revenue received <span>· all time</span></dt>
          <dd>{usd(lastSynced ? totalEarned : null)}</dd>
          <DailyChart days={days} kind="revenue" ready={ready} />
        </div>
        <div className={styles.metricCard}>
          <dt>Debt repaid <span>· all time</span></dt>
          <dd>{usd(lastSynced ? totalRepaid : null)}</dd>
          <DailyChart days={days} kind="repayment" ready={ready} />
        </div>
      </dl>
      <p className={styles.caption}>
        {ready ? "Charts show daily amounts from loaded activity and follow your filters. Totals are all time." : "Activity charts will appear after synchronization."}
        {ledgerCursor && " Dashed bars mark history still to load; the oldest loaded day may be partial."}
        {ready && (ledgerError || connectionError) && <span role="status"> Showing last available activity. Refresh to update.</span>}
      </p>
    </section>
  );
}
