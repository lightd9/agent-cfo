"use client";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { Card } from "../motion/card";
import { useTreasury, usd, EXPLORER, shortTx } from "./treasury-provider";
import styles from "./earnings.module.css";

function ResearchBook() {
  const id = useId();
  return (
    <svg className={styles.book} viewBox="0 0 128 128" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-cover`} x1="39" y1="21" x2="107" y2="101" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3E4C52" /><stop offset="1" stopColor="#15242C" />
        </linearGradient>
        <linearGradient id={`${id}-spine`} x1="23" y1="20" x2="40" y2="101" gradientUnits="userSpaceOnUse">
          <stop stopColor="#647078" /><stop offset="1" stopColor="#26353C" />
        </linearGradient>
        <linearGradient id={`${id}-pages`} x1="36" y1="95" x2="100" y2="111" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBFCFC" /><stop offset="1" stopColor="#BFC8CC" />
        </linearGradient>
        <linearGradient id={`${id}-edge`} x1="99" y1="24" x2="109" y2="103" gradientUnits="userSpaceOnUse">
          <stop stopColor="#86949A" /><stop offset="1" stopColor="#293C45" />
        </linearGradient>
      </defs>
      <ellipse cx="65" cy="112" rx="43" ry="7" fill="#17242C" opacity=".10" />
      <path d="m25 22 66-12 15 9-66 13-15-10Z" fill="#819097" />
      <path d="m25 22 15 10v76l-15-9V22Z" fill={`url(#${id}-spine)`} />
      <path d="m40 32 66-13v79l-66 13V32Z" fill={`url(#${id}-cover)`} />
      <path d="m106 19 3 3v79l-3-3V19Z" fill={`url(#${id}-edge)`} />
      <path d="m40 102 61-12 5 5v8l-66 13v-14Z" fill={`url(#${id}-pages)`} />
      <path d="m40 106 63-12M40 110l63-12" stroke="#AAB6BB" strokeWidth=".8" opacity=".65" />
      <path d="m40 111 66-13 3 4-69 14-15-10v-7l15 12Z" fill="#23343D" />
      <path d="m40 32 66-13M40 32v70" stroke="white" strokeOpacity=".17" />
      <path d="m29 28 5 3v68l-5-3V28Z" fill="white" opacity=".09" />
      <path d="m50 43 43-9" stroke="#B0C0C7" strokeWidth="2" strokeLinecap="round" />
      <path d="m50 49 28-6" stroke="#B0C0C7" strokeWidth="2" strokeLinecap="round" opacity=".4" />
      <path d="m52 82 9-13 10 4 10-16 13-6" stroke="#A8D3B6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m52 88 42-9" stroke="white" strokeWidth="1" strokeOpacity=".18" />
      <circle cx="94" cy="51" r="3" fill="#CAE9D3" />
      <path d="m88 97 6-1v13l-3-2-3 3V97Z" fill="#94B7A1" />
    </svg>
  );
}

export default function EarningsPanel({ children }: { children?: ReactNode }) {
  const {
    pos,
    health,
    connectionError,
    busy,
    act,
    isTestnet,
    actionsLocked,
    actionReason,
    pendingDebt,
    pendingStock,
  } = useTreasury();
  const lastSale = pos?.lastConfirmedSale;
  const worker = health?.autonomy;
  const hold = pos?.protectedPendingPaymentUsdc;
  const protectedCash = pos?.protectedCashUsdc;
  const receiptAvailable = lastSale?.execution === "testnet" && /^0x[\da-f]{64}$/i.test(lastSale.txHash ?? "");
  const saleTime = lastSale && Number.isFinite(lastSale.ts)
    ? new Date(lastSale.ts < 1e12 ? lastSale.ts * 1000 : lastSale.ts)
    : null;
  const lastObserved = worker?.lastObservedAt ? new Date(worker.lastObservedAt) : null;
  const nextAction = connectionError
    ? "Refresh the treasury observation before assessing the next action."
    : !pos
      ? "Waiting for a verified treasury observation."
      : pos.pendingExecution
        ? `Reconcile the original ${pos.pendingExecution.kind} transaction before any new execution.`
        : health?.accountingHealthy === false
          ? "Accounting is unhealthy. Preserve the store and reconcile it before execution."
          : (hold ?? 0) > 0
            ? "Reconcile unresolved research payments into their original sale allocations. This cash remains protected meanwhile."
            : worker?.lastError
              ? worker.lastError
              : health?.payToMatchesAgent === false
                ? "The payment recipient differs from the treasury. Allocation is paused."
                : !isTestnet
                  ? "Live treasury execution requires configured Base Sepolia testnet mode."
                  : pendingDebt + pendingStock <= 0
                    ? "No earned allocation is pending. Held stock may be supplied separately when eligible."
                    : pos.walletUsdc == null
                      ? "Wallet cash is unavailable. Keep the allocations pending until observation recovers."
                      : (pos.eligibleCashUsdc ?? Math.max(0, pos.walletUsdc - pos.reserveUsdc)) <= 0
                        ? "No cash is available above protected amounts. Earned allocations remain pending."
                        : pendingDebt > 0 && pos.debtUsdc > 0
                          ? "Next allocation review checks eligible debt repayment, then the funded stock allocation. Confirmed receipts establish what actually executed."
                          : !health?.stockDeskConfigured
                            ? "Stock allocation needs a configured, funded test-stock desk. It remains pending."
                            : pos.mirroredFeedStale
                              ? "Stock allocation is waiting for a fresh mirrored NAV. Debt repayment does not require NAV."
                              : "Next allocation review checks stock budget, reserve floor, inventory and the live quote before buying; supply is a separate action.";

  return (
    <div className={styles.grid} id="earnings">
      <div className={styles.column}>
        <Card className={`panel ${styles.card}`} role="region" aria-labelledby="research-product-title">
          <div className={`section-heading ${styles.heading}`}>
            <div>
              <span className="eyebrow">EARN FROM RESEARCH</span>
              <h2 id="research-product-title">Brief revenue</h2>
            </div>
            <span className="price-chip">$5 test USDC</span>
          </div>
          <div className={styles.product}>
            <ResearchBook />
            <div className={styles.productCopy}>
              <strong>NVDA research brief</strong>
              <span>Bull / bear case · sources · key risks</span>
              <small>Facts, assumptions, and opinions separated</small>
            </div>
          </div>
          <p className={styles.note}>An educational NVDA brief is delivered only after the x402 payment is verified and settled.</p>
          <Link className={`button button-primary ${styles.buyerLink}`} href="/brief">View buyer page <span aria-hidden="true">↗</span></Link>
        </Card>

        <Card className={`panel ${styles.card}`} role="region" aria-labelledby="last-earning-title">
          <div className={`section-heading ${styles.heading}`}>
            <div><span className="eyebrow">LATEST PAYMENT</span><h2 id="last-earning-title">Last recorded earning</h2></div>
          </div>
          {lastSale ? <>
            <p className={styles.saleValue}>{usd(lastSale.amountUsdc)} <span>test USDC</span></p>
            <p className={styles.saleMeta}>{lastSale.execution === "testnet" ? "Confirmed Base Sepolia payment" : "Simulation only"}</p>
            {saleTime && Number.isFinite(saleTime.getTime()) && <p className={styles.note}>{saleTime.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC · {lastSale.artifactId ? "Research artifact purchase" : "Historical template purchase; no sourced artifact"}</p>}
            {receiptAvailable && <a className={`tx-link ${styles.receipt}`} href={`${EXPLORER}/tx/${lastSale.txHash}`} target="_blank" rel="noreferrer">Payment receipt {shortTx(lastSale.txHash!)} <span aria-hidden="true">↗</span></a>}
            {lastSale.artifactHash && <p className={`${styles.note} ${styles.hash}`}>Purchased report SHA-256: <code>{lastSale.artifactHash}</code></p>}
            {lastSale.execution === "testnet" && !receiptAvailable && <p className={styles.note}>Settlement receipt is unavailable in this observation.</p>}
          </> : <p className={styles.note}>{pos?.lastConfirmedSale === null ? "No confirmed earning is recorded." : "The last earning is unavailable in this service observation."}</p>}
        </Card>

        <Card className={`panel ${styles.card}`} role="region" aria-labelledby="allocation-policy-title">
          <div className={`section-heading ${styles.heading}`}>
            <div><span className="eyebrow">PER $5 PAYMENT</span><h2 id="allocation-policy-title">Policy allocation</h2></div>
          </div>
          <div className="allocation-bar" aria-hidden="true"><i /><i /><i /></div>
          <div className={styles.splits}>
            <div><small>50% of payment</small><strong>$2.50</strong><span>Reserve earmark</span></div>
            <div><small>Up to 30%</small><strong>$1.50</strong><span>Debt maximum</span></div>
            <div><small>At least 20%</small><strong>$1.00</strong><span>Test-stock allocation</span></div>
          </div>
          <p className={styles.note}>Unused debt allocation rolls into stock. With no debt, a $5 sale earmarks $2.50 reserve and $2.50 stock. Allocations await their own execution receipts.</p>
          <div className={styles.pending}>
            <h3>Awaiting execution</h3>
            <div className={styles.dataRow}><span>Pending to repay</span><strong>{usd(pos ? pendingDebt : null)}</strong></div>
            <div className={styles.dataRow}><span>Pending stock buy</span><strong>{usd(pos ? pendingStock : null)}</strong></div>
          </div>
          <button
            className="button button-dark full-button"
            disabled={!!busy || pendingDebt + pendingStock <= 0 || !isTestnet || health?.payToMatchesAgent === false || actionsLocked}
            onClick={() => act("Allocate surplus", "/treasury/allocate", {})}
          >
            {busy === "Allocate surplus" ? "Executing allocations…" : "Review pending allocations"} <span aria-hidden="true">→</span>
          </button>
          <p className="action-helper" role="status">
            {actionReason || (health?.payToMatchesAgent === false ? "Receiving wallet differs from the agent wallet. Allocation is paused." : pendingDebt + pendingStock <= 0 ? "No allocations are pending." : "Review repayment and stock outcomes before execution.")}
          </p>
          {actionsLocked && !connectionError && health?.mutationAuthenticationConfigured && <p className="setup-hint">Enter the operator access token in the network panel to enable protected treasury actions.</p>}
          {!health?.stockDeskConfigured && pendingStock > 0 && <p className="setup-hint">Eligible debt repayment is checked separately. Stock allocation stays pending until a funded test stock desk is configured.</p>}
        </Card>
      </div>

      <div className={styles.column}>
        <Card className={`panel ${styles.card}`} role="region" aria-labelledby="protected-cash-title">
          <div className={`section-heading ${styles.heading}`}>
            <div><span className="eyebrow">CASH SAFEGUARDS</span><h2 id="protected-cash-title">Protected cash</h2></div>
          </div>
          <div className={styles.dataRow}><span>Reserve earmark</span><strong>{usd(pos?.reserveUsdc)}</strong></div>
          <div className={styles.dataRow}><span>Unresolved payment hold</span><strong>{usd(hold)}</strong></div>
          <div className={`${styles.dataRow} ${styles.total}`}><span>Total protected cash</span><strong>{usd(protectedCash)}</strong></div>
          <p className={styles.note}>These amounts overlap vault cash. Reserve is an accounting earmark; unresolved sale cash is held until reconciliation. The onchain stock-purchase reserve floor is a separate execution limit.</p>
        </Card>

        <Card className={`panel ${styles.card}`} role="region" aria-labelledby="cfo-worker-title">
          <div className={`section-heading ${styles.heading}`}>
            <div><span className="eyebrow">AUTOMATION</span><h2 id="cfo-worker-title">Bounded CFO worker</h2></div>
          </div>
          <dl className={styles.workerDetails}>
            <div><dt>Worker state</dt><dd>{!worker ? "Unavailable" : !worker.enabled ? "Disabled" : worker.running ? "Enabled · running" : worker.lastError ? "Enabled · blocked" : "Enabled · waiting"}</dd></div>
            <div><dt>Last observed</dt><dd>{lastObserved && Number.isFinite(lastObserved.getTime()) ? lastObserved.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "Not observed"}</dd></div>
            <div><dt>Last worker action</dt><dd>{worker?.lastAction ?? "None reported"}</dd></div>
          </dl>
          <div className={styles.blocker}><strong>Next action or blocker</strong><p>{nextAction}</p></div>
          <p className={styles.note}>The worker can reconcile, repay, allocate earned funds and optionally supply stock. It does not initiate borrowing. A reported worker action is separate from its confirmed chain receipts.</p>
          {worker?.enabled === false && pendingDebt + pendingStock > 0 && <p className={styles.note}>Automatic allocation is disabled. An authorized operator can review the pending allocation in Policy allocation.</p>}
        </Card>
        {children}
      </div>
    </div>
  );
}
