"use client";

import { useTreasury, usd } from "./treasury-provider";

export default function CashflowPanel() {
  const { pos, lastSynced, totalRepaid } = useTreasury();

  return (
    <section className="panel reserve-mini">
      <div className="section-heading">
        <div>
          <span className="eyebrow">CASH MOVEMENTS</span>
          <h2>Cashflow</h2>
        </div>
      </div>
      <p className="panel-intro">
        Reporting periods differ; these amounts are not a net cashflow total.
      </p>
      <div className="cashflow-line">
        <span>
          <i className="income-dot" />
          Revenue received (all time)
        </span>
        <strong>{usd(pos?.revenueTotalUsdc)}</strong>
      </div>
      <div className="cashflow-line">
        <span>
          <i className="repay-dot" />
          Debt repaid (all time)
        </span>
        <strong>{usd(lastSynced ? totalRepaid : null)}</strong>
      </div>
      <div className="cashflow-line">
        <span>
          <i className="cost-dot" />
          Operating cost counter (period unverified)
        </span>
        <strong>{usd(pos?.spentTodayUsdc)}</strong>
      </div>
      <p className="panel-note">
        {lastSynced
          ? "Revenue and repayment counters cover the service’s full history, including events beyond the loaded activity page."
          : "Repayment reporting window is awaiting synchronization."}
      </p>
      <p className="panel-note">
        The service does not provide the cost counter’s date, so it cannot be
        verified as today’s costs. Costs are demo accounting entries; no compute
        vendor is paid by this app.
      </p>
    </section>
  );
}
