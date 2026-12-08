"use client";

import { useId } from "react";
import { useTreasury, usd, EXPLORER } from "./treasury-provider";

function MetricSymbol({
  kind,
}: {
  kind: "wallet" | "reserve" | "debt" | "risk";
}) {
  const id = `metric-${useId().replace(/:/g, "")}`;
  const face = `url(#${id}-face)`;
  const edge = `url(#${id}-edge)`;
  const top = `url(#${id}-top)`;
  const highlight = `url(#${id}-highlight)`;

  return (
    <svg
      className="metric-symbol"
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`${id}-face`}
          x1="4"
          y1="4"
          x2="23"
          y2="24"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#60B5FF" />
          <stop offset=".46" stopColor="#1684EE" />
          <stop offset="1" stopColor="#0754B9" />
        </linearGradient>
        <linearGradient
          id={`${id}-edge`}
          x1="8"
          y1="8"
          x2="25"
          y2="25"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#194C8C" />
          <stop offset="1" stopColor="#0B254E" />
        </linearGradient>
        <linearGradient
          id={`${id}-top`}
          x1="8"
          y1="3"
          x2="21"
          y2="14"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#B0E1FF" />
          <stop offset="1" stopColor="#3D9BF2" />
        </linearGradient>
        <linearGradient
          id={`${id}-highlight`}
          x1="5"
          y1="5"
          x2="20"
          y2="21"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="white" stopOpacity=".8" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse
        cx="14.5"
        cy="24.5"
        rx="10.5"
        ry="1.5"
        fill="#0B254E"
        opacity=".1"
      />
      {kind === "wallet" ? (
        <>
          <path
            d="m5 6.5 15-3a2 2 0 0 1 2.4 2V11H4V8.5a2 2 0 0 1 1-2Z"
            fill={edge}
          />
          <path
            d="m6 7.5 13.5-2.7a.6.6 0 0 1 .7.6V9H5.8V8a.6.6 0 0 1 .2-.5Z"
            fill={top}
          />
          <path
            d="m22 8 3 2v11a2.5 2.5 0 0 1-2.5 2.5H6.8l-3-2.1L22 8Z"
            fill={edge}
          />
          <rect x="3" y="8" width="20" height="14" rx="3" fill={face} />
          <path
            d="M6 9h13.5"
            stroke={highlight}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path d="M18 12h6v7h-6a3.5 3.5 0 0 1 0-7Z" fill={edge} />
          <path d="M18 12h5v5.5h-5a2.75 2.75 0 0 1 0-5.5Z" fill={top} />
          <circle cx="18.3" cy="14.7" r="1" fill="#16477E" />
          <path
            d="M6 18v1a1 1 0 0 0 1 1h6"
            stroke="#97D5FF"
            strokeOpacity=".5"
            strokeLinecap="round"
          />
        </>
      ) : kind === "reserve" ? (
        <>
          <path
            d="M12 7.5h12v12c0 2-2.7 3.5-6 3.5s-6-1.5-6-3.5v-12Z"
            fill={edge}
          />
          <path
            d="M12 7.5h10.5v11.7c0 1.8-2.2 3.2-5.2 3.2S12 21 12 19.2V7.5Z"
            fill={face}
          />
          <path
            d="M12.8 12c2.7 1.7 7.4 1.7 10.4 0M12.8 16c2.7 1.7 7.4 1.7 10.4 0M12.8 20c2.7 1.7 7.4 1.7 10.4 0"
            stroke="#072D65"
            strokeOpacity=".4"
          />
          <ellipse cx="18" cy="7.5" rx="6" ry="3.5" fill={top} />
          <ellipse
            cx="18"
            cy="7.5"
            rx="3.8"
            ry="1.8"
            stroke="#D8F0FF"
            strokeOpacity=".65"
          />
          <path
            d="M3 14.5h13V21c0 2-2.9 3.6-6.5 3.6S3 23 3 21v-6.5Z"
            fill={edge}
          />
          <path
            d="M3 14.5h11.4V21c0 1.7-2.4 3.1-5.6 3.1S3 22.7 3 21v-6.5Z"
            fill={face}
          />
          <path
            d="M3.8 18c3 1.8 7.8 1.8 11.3 0M3.8 21c3 1.8 7.8 1.8 11.3 0"
            stroke="#073875"
            strokeOpacity=".45"
          />
          <ellipse cx="9.5" cy="14.5" rx="6.5" ry="3.5" fill={top} />
          <ellipse
            cx="9.5"
            cy="14.5"
            rx="4.2"
            ry="1.8"
            stroke="#E1F3FF"
            strokeOpacity=".8"
          />
          <path
            d="M5 14.2c.8-.8 2.6-1.3 4.6-1.3"
            stroke="white"
            strokeOpacity=".7"
            strokeLinecap="round"
          />
        </>
      ) : kind === "debt" ? (
        <>
          <path d="m8 3 12 1 5 5v15H8L5 21 8 3Z" fill={edge} />
          <path d="M5 3h13l5 5v14H5V3Z" fill={face} />
          <path d="M18 3v5h5l-5-5Z" fill={top} />
          <path
            d="M7 5h8"
            stroke={highlight}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M9 9h5M9 12h4M9 17h3"
            stroke="#D9EFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M18 12v7m-2.5-2.5L18 19l2.5-2.5"
            stroke="white"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7 20h7"
            stroke="#9DD7FF"
            strokeOpacity=".5"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <rect x="5" y="5" width="20" height="20" rx="6" fill={edge} />
          <rect x="3" y="3" width="20" height="20" rx="6" fill={face} />
          <path
            d="M6 11V9a3 3 0 0 1 3-3h8"
            stroke={highlight}
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="m9 18 8-10"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="9" cy="9" r="2" fill="#0A58B3" />
          <circle cx="8.5" cy="8.5" r="1.7" fill="#D8EFFF" />
          <circle cx="17.5" cy="17.5" r="2" fill="#06468F" />
          <circle cx="17" cy="17" r="1.7" fill="#E1F3FF" />
        </>
      )}
    </svg>
  );
}
export default function MetricsBand() {
  const { pos, health, connectionError, ltv, maxLtvPct } = useTreasury();
  const dailyInterest = pos ? pos.debtUsdc * pos.borrowApyPct / 100 / 365 : null;
  const hub = health?.testLendingHub;
  const borrower = health?.treasuryAddress ?? health?.agentWallet;

  return (
    <section className="metrics-grid" aria-label="Key treasury metrics">
      <article className="metric-card">
        <h2 className="metric-head">
          <MetricSymbol kind="wallet" />
          <span>Wallet cash</span>
        </h2>
        <div className="metric-value">{usd(pos?.walletUsdc)}</div>
        <div className="metric-foot">
          <span>Above reserve: {usd(pos?.eligibleCashUsdc)}</span>
          <span>Observed test USDC · execution limits apply</span>
        </div>
      </article>
      <article className="metric-card">
        <h2 className="metric-head">
          <MetricSymbol kind="reserve" />
          <span>Policy reserve</span>
        </h2>
        <div className="metric-value">{usd(pos?.reserveUsdc)}</div>
        <div className="metric-foot">
          <span>Earmark within wallet cash</span>
          <span>Not an additional asset or escrow</span>
        </div>
      </article>
      <article className="metric-card">
        <h2 className="metric-head">
          <MetricSymbol kind="debt" />
          <span>Agent treasury debt</span>
        </h2>
        <div className="metric-value">{pos ? usd(pos.debtUsdc) : "—"}</div>
        <div className="metric-foot">
          <span>
            {pos?.borrowApyPct ?? "—"}% demo APR ·{" "}
            {dailyInterest !== null && dailyInterest > 0 && dailyInterest < 0.01 ? "<$0.01" : usd(dailyInterest)}/day estimated
          </span>
          <span>{pos?.dataSource === "onchain" ? "Onchain test-USDC loan + interest" : pos?.dataSource === "simulation" ? "Simulated test-USDC loan" : "Loan source awaiting verification"}</span>
          <details><summary>Borrower and lender</summary>
            <p>The seller agent treasury borrows test USDC against deposited tNVDAc collateral. This balance is owed to the project-built TestLendingHub on Base Sepolia.</p>
            {borrower && /^0x[0-9a-fA-F]{40}$/.test(borrower) && <p><a href={`${EXPLORER}/address/${borrower}`} target="_blank" rel="noreferrer">Borrower: agent treasury vault ↗</a></p>}
            {hub && /^0x[0-9a-fA-F]{40}$/.test(hub) && <p><a href={`${EXPLORER}/address/${hub}`} target="_blank" rel="noreferrer">Lender: TestLendingHub ↗</a></p>}
            <p>Test assets only. This is not a customer loan or an Aave position.</p>
          </details>
        </div>
      </article>
      <article className="metric-card metric-risk">
        <h2 className="metric-head">
          <MetricSymbol kind="risk" />
          <span>Loan-to-value</span>
        </h2>
        <div className="metric-value">
          {pos
            ? Number.isFinite(ltv)
              ? `${ltv.toFixed(2)}%`
              : "Unbounded"
            : "—"}
        </div>
        <div className="mini-gauge" aria-hidden="true">
          <div
            className="mini-gauge-fill"
            style={{ width: `${Math.min(100, (ltv / 70) * 100)}%` }}
          />
          <i style={{ left: `${(maxLtvPct / 70) * 100}%` }} />
        </div>
        <div className="metric-foot">
          <span>Agent limit {maxLtvPct}% · hub max 70%</span>
          <span
            className={`risk-state ${ltv < maxLtvPct ? "safe" : ltv < 50 ? "watch" : "danger"}`}
          >
            {!pos || connectionError
              ? "UNVERIFIED"
              : pos.mirroredFeedStale || pos.borrowingFeedStale
                ? "STALE NAV"
                : ltv < maxLtvPct
                  ? "IN POLICY"
                  : ltv < 50
                    ? "WATCH"
                    : "HIGH RISK"}
          </span>
        </div>
      </article>
    </section>
  );
}
