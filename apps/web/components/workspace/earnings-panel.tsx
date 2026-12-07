"use client";
import Link from "next/link";
import { useTreasury, usd, EXPLORER, shortTx } from "./treasury-provider";

export default function EarningsPanel() {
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
    <section className="panel earn-panel" id="earnings">
      <div className="section-heading">
        <div>
          <span className="eyebrow">EARN FROM RESEARCH</span>
          <h2>Brief revenue &amp; allocations</h2>
        </div>
        <span className="price-chip">$5 test USDC</span>
      </div>
      <p className="panel-intro">
        An educational NVDA brief is delivered only after the x402 payment is
        verified and settled.
      </p>
      <div className="brief-product">
        <div className="brief-art" aria-hidden="true">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 3h8l4 4v14H6V3Z" />
            <path d="M14 3v5h4M9 12h6M9 16h6" />
          </svg>
        </div>
        <div>
          <strong>NVDA research brief</strong>
          <span>Bull / bear case · sources · key risks</span>
          <small>Facts, assumptions, and opinions separated</small>
        </div>
      </div>
      <div className="allocation-preview">
        <h3>Last recorded earning</h3>
        {lastSale ? <>
          <p><strong>{usd(lastSale.amountUsdc)} test USDC</strong> · {lastSale.execution === "testnet" ? "Confirmed Base Sepolia payment" : "Simulation only"}</p>
          {saleTime && Number.isFinite(saleTime.getTime()) && <p className="panel-note">{saleTime.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC · {lastSale.artifactId ? "Research artifact purchase" : "Historical template purchase; no sourced artifact"}</p>}
          {receiptAvailable && <a className="tx-link" href={`${EXPLORER}/tx/${lastSale.txHash}`} target="_blank" rel="noreferrer">Payment receipt {shortTx(lastSale.txHash!)}</a>}
          {lastSale.artifactHash && <p className="panel-note">Purchased report SHA-256: <code>{lastSale.artifactHash}</code></p>}
          {lastSale.execution === "testnet" && !receiptAvailable && <p className="panel-note">Settlement receipt is unavailable in this observation.</p>}
        </> : <p className="panel-note">{pos?.lastConfirmedSale === null ? "No confirmed earning is recorded." : "The last earning is unavailable in this service observation."}</p>}
      </div>
      <div className="allocation-preview">
        <div className="allocation-title">
          <strong>Policy allocation</strong>
          <span>per $5 payment</span>
        </div>
        <div className="allocation-bar">
          <i />
          <i />
          <i />
        </div>
        <div className="allocation-splits">
          <div>
            <small>50% of payment</small>
            <strong>$2.50</strong>
            <span>Reserve earmark</span>
          </div>
          <div>
            <small>Up to 30% of payment</small>
            <strong>$1.50</strong>
            <span>Debt maximum</span>
          </div>
          <div>
            <small>At least 20% of payment</small>
            <strong>$1.00</strong>
            <span>Test-stock allocation</span>
          </div>
        </div>
        <p className="panel-note">Unused debt allocation rolls into stock. With no debt, a $5 sale earmarks $2.50 reserve and $2.50 stock. Allocations await their own execution receipts.</p>
      </div>
      <Link className="button button-primary" href="/brief">
        View buyer page
      </Link>
      <div className="pending-allocation">
        <h3>Protected cash</h3>
        <div><span>Reserve earmark</span><strong>{usd(pos?.reserveUsdc)}</strong></div>
        <div><span>Unresolved payment hold</span><strong>{usd(hold)}</strong></div>
        <div><span>Total protected cash</span><strong>{usd(protectedCash)}</strong></div>
        <p className="panel-note">These amounts overlap vault cash. Reserve is an accounting earmark; unresolved sale cash is held until reconciliation. The onchain stock-purchase reserve floor is a separate execution limit.</p>
        <h3>Awaiting execution</h3>
        <div>
          <span>Pending to repay</span>
          <strong>{usd(pos ? pendingDebt : null)}</strong>
        </div>
        <div>
          <span>Pending stock buy</span>
          <strong>{usd(pos ? pendingStock : null)}</strong>
        </div>
      </div>
      <div className="allocation-preview">
        <h3>Bounded CFO worker</h3>
        <dl>
          <dt>Worker state</dt><dd>{!worker ? "Unavailable" : !worker.enabled ? "Disabled" : worker.running ? "Enabled · running" : worker.lastError ? "Enabled · blocked" : "Enabled · waiting"}</dd>
          <dt>Last observed</dt><dd>{lastObserved && Number.isFinite(lastObserved.getTime()) ? lastObserved.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "Not observed"}</dd>
          <dt>Last worker action</dt><dd>{worker?.lastAction ?? "None reported"}</dd>
        </dl>
        <p className="panel-note">The worker can reconcile, repay, allocate earned funds and optionally supply stock. It does not initiate borrowing. A reported worker action is separate from its confirmed chain receipts.</p>
        <p className="panel-note"><strong>Next action or blocker: </strong>{nextAction}</p>
        {worker?.enabled === false && pendingDebt + pendingStock > 0 && <p className="panel-note">Automatic allocation is disabled. An authorized operator can review the pending allocation below.</p>}
      </div>
      <button
        className="button button-dark full-button"
        disabled={
          !!busy ||
          pendingDebt + pendingStock <= 0 ||
          !isTestnet ||
          health?.payToMatchesAgent === false ||
          actionsLocked
        }
        onClick={() => act("Allocate surplus", "/treasury/allocate", {})}
      >
        {busy === "Allocate surplus"
          ? "Executing allocations…"
          : "Review pending allocations"}{" "}
        <span>→</span>
      </button>
      <p className="action-helper" role="status">
        {actionReason ||
          (health?.payToMatchesAgent === false
            ? "Receiving wallet differs from the agent wallet. Allocation is paused."
            : pendingDebt + pendingStock <= 0
              ? "No allocations are pending."
              : "Review repayment and stock outcomes before execution.")}
      </p>
      {actionsLocked &&
        !connectionError &&
        health?.mutationAuthenticationConfigured && (
          <p className="setup-hint">
            Enter the operator access token in the network panel to enable protected
            treasury actions.
          </p>
        )}
      {!health?.stockDeskConfigured && pendingStock > 0 && (
        <p className="setup-hint">
          Eligible debt repayment is checked separately. Stock allocation stays
          pending until a funded test stock desk is configured.
        </p>
      )}
    </section>
  );
}
