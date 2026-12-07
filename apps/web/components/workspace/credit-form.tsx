"use client";

import { useTreasury, usd } from "./treasury-provider";

export default function CreditForm() {
  const {
    pos,
    status,
    busy,
    amount,
    repayAmount,
    actionTab,
    act,
    projectedDebt,
    projectedLtv,
    overLimit,
    maxLtvPct,
    maxBorrowUsdc,
    isTestnet,
    actionsLocked,
    vaultBorrowPaused,
    repayMaximum,
    actionReason,
    setAmount,
    setRepayAmount,
    setActionTab,
  } = useTreasury();

  return (
    <section className="panel action-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">POLICY-CONTROLLED CREDIT</span>
          <h2>Credit line</h2>
        </div>
        <span className="credit-mark"></span>
      </div>
      <div className="action-tabs" role="group" aria-label="Credit action">
        <button
          aria-pressed={actionTab === "borrow"}
          className={actionTab === "borrow" ? "active" : ""}
          onClick={() => setActionTab("borrow")}
        >
          Borrow
        </button>
        <button
          aria-pressed={actionTab === "repay"}
          className={actionTab === "repay" ? "active" : ""}
          onClick={() => setActionTab("repay")}
        >
          Repay
        </button>
      </div>
      <div className="amount-input-wrap">
        <label htmlFor="amount-input">
          {actionTab === "borrow" ? "Amount to borrow" : "Amount to repay"}
        </label>
        <div>
          <span>$</span>
          <input
            id="amount-input"
            type="number"
            min="0.01"
            step="0.01"
            value={actionTab === "borrow" ? amount : repayAmount}
            onChange={(event) =>
              actionTab === "borrow"
                ? setAmount(Number(event.target.value))
                : setRepayAmount(Number(event.target.value))
            }
          />
          <b>USDC</b>
        </div>
      </div>
      <div className="quick-amounts">
        {[0.25, 0.5, 1].map((fraction) => (
          <button
            key={fraction}
            onClick={() => {
              const value =
                Math.floor(
                  (actionTab === "borrow"
                    ? (pos?.borrowCapacityUsdc ?? 0)
                    : repayMaximum) *
                    fraction *
                    100,
                ) / 100;
              actionTab === "borrow" ? setAmount(value) : setRepayAmount(value);
            }}
          >
            {fraction === 1 ? "Maximum" : `${fraction * 100}%`}
          </button>
        ))}
      </div>
      <div className="credit-capacity">
        <div>
          <span>Eligible borrowing</span>
          <strong>{pos ? usd(pos.borrowCapacityUsdc) : "Loading"}</strong>
        </div>
        <div>
          <span>Hub liquidity</span>
          <strong>
            {pos?.hubLiquidityUsdc == null
              ? "Unavailable"
              : usd(pos.hubLiquidityUsdc)}
          </strong>
        </div>
        <p>
          Limited by {maxLtvPct}% LTV, {usd(maxBorrowUsdc)} total debt ceiling, liquidity and feed policy.
        </p>
      </div>
      <div className="preview-box">
        <h3>Position preview</h3>
        <div>
          <span>Current debt</span>
          <strong>{usd(pos?.debtUsdc)}</strong>
        </div>
        <div>
          <span>Projected debt</span>
          <strong>
            {usd(
              !pos
                ? null
                : actionTab === "borrow"
                  ? projectedDebt
                  : Math.max(0, pos.debtUsdc - repayAmount),
            )}
          </strong>
        </div>
        <div>
          <span>Projected LTV</span>
          <strong
            className={actionTab === "borrow" && overLimit ? "text-danger" : ""}
          >
            {!pos
              ? "Unavailable"
              : `${(actionTab === "borrow" ? projectedLtv : pos.collateralUsdc > 0 ? (Math.max(0, pos.debtUsdc - repayAmount) / pos.collateralUsdc) * 100 : pos.debtUsdc - repayAmount > 0 ? Infinity : 0).toFixed(2)}%`}
          </strong>
        </div>
      </div>
      {vaultBorrowPaused && actionTab === "borrow" && <div className="inline-warning">The treasury owner paused borrowing onchain. The owner must reopen the vault before new loans. Repayments remain available.</div>}
      {(pos?.weekendFreeze || pos?.weekendBorrowPaused || pos?.weekendDeriskWindow) && actionTab === "borrow" && (
        <div className="inline-warning">
          Borrowing is paused by the weekend or frozen NAV policy. Repayments
          remain available.
          {pos.weekendBorrowPaused && <><p>After the market reopens, review the current valuation and resume borrowing explicitly.</p><button className="inline-button" disabled={!!busy || !isTestnet || actionsLocked || vaultBorrowPaused || !!pos.weekendFreeze || !!pos.weekendDeriskWindow || !!pos.mirroredFeedStale || !!pos.borrowingFeedStale || pos.debtUsdc > pos.collateralUsdc * maxLtvPct / 100} onClick={() => void act("Resume borrowing", "/borrowing/resume", {})}>Review resuming borrowing</button></>}
        </div>
      )}
      {actionTab === "borrow" ? (
        <button
          className="button button-primary full-button"
          disabled={
            !!busy ||
            !isTestnet ||
            actionsLocked ||
            vaultBorrowPaused ||
            !!pos?.weekendFreeze ||
            !!pos?.weekendBorrowPaused ||
            !!pos?.weekendDeriskWindow ||
            !!pos?.mirroredFeedStale ||
            !!pos?.borrowingFeedStale ||
            !Number.isFinite(amount) ||
            amount <= 0 ||
            amount > (pos?.borrowCapacityUsdc ?? 0) ||
            overLimit
          }
          onClick={() =>
            act(`Borrow ${usd(amount)}`, "/borrow", { amountUsdc: amount })
          }
        >
          Borrow {usd(amount)} <span>→</span>
        </button>
      ) : (
        <button
          className="button button-primary full-button"
          disabled={
            !!busy ||
            !isTestnet ||
            actionsLocked ||
            !Number.isFinite(repayAmount) ||
            repayAmount <= 0 ||
            repayAmount > repayMaximum ||
            (pos?.debtUsdc ?? 0) <= 0
          }
          onClick={() =>
            act(`Repay ${usd(repayAmount)}`, "/repay", {
              amountUsdc: repayAmount,
            })
          }
        >
          Repay {usd(repayAmount)} <span>→</span>
        </button>
      )}
      <p className="action-helper" role="status">
        {actionReason ||
          (actionTab === "borrow"
            ? vaultBorrowPaused
              ? "The treasury owner paused borrowing onchain. Repayments remain available."
            : pos?.mirroredFeedStale || pos?.borrowingFeedStale
              ? "Updated valuation required before borrowing."
              : pos?.weekendFreeze || pos?.weekendBorrowPaused || pos?.weekendDeriskWindow
                ? "Borrowing is paused by the weekend or frozen NAV policy."
                : amount > (pos?.borrowCapacityUsdc ?? 0)
                  ? "Amount exceeds executable borrowing capacity."
                  : amount <= 0
                    ? "Enter a positive amount."
                    : ""
            : repayAmount <= 0
              ? "Enter a positive repayment amount."
              : "")}
      </p>
      <p className="action-helper" role="status">
        {actionTab === "repay"
          ? `Maximum repayment ${usd(repayMaximum)}: limited by debt and wallet cash after policy reserve. ${repayAmount > repayMaximum ? "Entered amount exceeds this limit." : ""}`
          : "Borrowing also requires sufficient hub liquidity; the displayed LTV preview alone does not establish executable capacity."}
      </p>
      <p className="fine-print">
        TestLendingHub is a project-built Base Sepolia test contract. It is not
        Aave. Real Aave addresses are read-only references.
      </p>
    </section>
  );
}
