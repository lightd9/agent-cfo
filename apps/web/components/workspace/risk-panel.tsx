"use client";

import { useTreasury, usd } from "./treasury-provider";

export default function RiskPanel() {
  const {
    pos,
    health,
    stress,
    connectionError,
    busy,
    stressView,
    act,
    ltv,
    maxLtvPct,
    isTestnet,
    actionsLocked,
    actionReason,
    setStressView,
  } = useTreasury();

  return (
    <section className="panel risk-panel" id="credit">
      <div className="section-heading">
        <div>
          <span className="eyebrow">CREDIT &amp; RISK</span>
          <h2>Credit risk</h2>
        </div>
        <span
          className={`health-pill ${pos && !connectionError && !pos.mirroredFeedStale && !pos.borrowingFeedStale && ltv < maxLtvPct ? "healthy" : "warning"}`}
        >
          <i />
          {!pos || connectionError
            ? "Awaiting sync"
            : pos.mirroredFeedStale || pos.borrowingFeedStale
              ? "Stale valuation"
              : ltv < maxLtvPct
                ? "Within policy"
                : "Review position"}
        </span>
      </div>
      <div className="risk-summary">
        <div>
          <span>Current LTV</span>
          <strong>
            {pos
              ? Number.isFinite(ltv)
                ? `${ltv.toFixed(2)}%`
                : "Unbounded"
              : "Unavailable"}
          </strong>
        </div>
        <div>
          <span>New borrowing ceiling</span>
          <strong>{maxLtvPct}%</strong>
        </div>
        <div>
          <span>Remaining capacity</span>
          <strong>{usd(pos?.borrowCapacityUsdc)}</strong>
        </div>
      </div>
      <p className="panel-note">
        Policy scale: {maxLtvPct}% new-borrow ceiling → 50% warning → 60% de-risk alert.
      </p>
      <details>
        <summary>Hub limit and health factor</summary>
        <p>
          Custom hub maximum LTV: 70%. Health factor is collateral value × 70%
          divided by debt;{" "}
          {pos?.healthFactor == null
            ? "no finite health factor is reported"
            : `current value ${pos.healthFactor.toFixed(2)}`}
          . The test hub has no liquidation execution.
        </p>
      </details>
      <section aria-label="Live de-risk execution">
        <h3>Live treasury action</h3>
        <p>
          Repay debt from wallet cash above reserve toward a {Math.min(30, maxLtvPct)}% LTV target.
          This executes transactions.
        </p>
        <button
          className="button button-primary inline-button"
          disabled={!!busy || !isTestnet || actionsLocked}
          onClick={() => act("Weekend de-risk", "/friday-derisk", {})}
        >
          De-risk to {Math.min(30, maxLtvPct)}%
        </button>
        <p>
          {actionReason || "Review the required repayment before execution."}
        </p>
      </section>
      <div className="stress-heading">
        <div>
          <strong>Collateral stress test</strong>
          <span>
            {stressView === "current"
              ? `${pos?.dataSource === "onchain" ? "Observed chain" : "Simulation"} debt · hypothetical NAV changes`
              : "Illustrative 40% starting LTV · no funds move"}
          </span>
        </div>
        <div className="risk-actions">
          <button
            className="button button-primary inline-button"
            onClick={() =>
              setStressView(
                stressView === "current" ? "illustrative" : "current",
              )
            }
          >
            {stressView === "current"
              ? "Show 40% example"
              : "Show live position"}
          </button>
        </div>
      </div>
      <div className="stress-list">
        {stress.map((row) => {
          const currentPct = row.ltvUnbounded
            ? Infinity
            : (row.ltvPct ?? (row.ltvBps ?? 0) / 100);
          const pct =
            stressView === "current"
              ? currentPct
              : pos && pos.collateralUsdc > 0
                ? 40 / (1 - row.dropPct / 100)
                : 0;
          const hf =
            stressView === "current"
              ? row.healthFactor
              : pct > 0
                ? 70 / pct
                : null;
          return (
            <div className="stress-row" key={row.dropPct}>
              <span className="stress-label">NAV −{row.dropPct}%</span>
              <div className="stress-track">
                <span
                  className={pct >= 50 ? "hot" : pct >= 40 ? "warm" : ""}
                  style={{ width: `${Math.min(100, (pct / 70) * 100)}%` }}
                />
              </div>
              <strong>{pct.toFixed(1)}% LTV</strong>
              <small>HF {hf?.toFixed(2) ?? "—"}</small>
            </div>
          );
        })}
      </div>
      <div className="risk-note">
        <span>↗</span>
        <span>
          Policy thresholds are 50% LTV for warning and 60% for de-risking. The
          stress view is hypothetical; it never changes the live position.
        </span>
      </div>
    </section>
  );
}
