"use client";

import { ArrowDownLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import { Card } from "../motion/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../motion/tabs";
import { useTreasury, usd } from "./treasury-provider";
import styles from "./credit.module.css";

export default function CreditForm() {
  const {
    pos,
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
  const maximumCandidate =
    actionTab === "borrow" ? pos?.borrowCapacityUsdc ?? 0 : repayMaximum;
  const sliderMaximum = Number.isFinite(maximumCandidate)
    ? Math.max(0, maximumCandidate)
    : 0;
  const currentAmount = actionTab === "borrow" ? amount : repayAmount;
  const sliderAmount = Math.min(
    sliderMaximum,
    Math.max(0, Number.isFinite(currentAmount) ? currentAmount : 0),
  );
  const sliderProgress = sliderMaximum > 0 ? (sliderAmount / sliderMaximum) * 100 : 0;
  const setCurrentAmount = (value: number) =>
    actionTab === "borrow" ? setAmount(value) : setRepayAmount(value);

  return (
    <Card className={`panel action-panel ${styles.creditPanel}`} role="region" aria-labelledby="credit-line-heading">
      <div className={`section-heading ${styles.heading}`}>
        <div>
          <span className="eyebrow">POLICY-CONTROLLED CREDIT</span>
          <h2 id="credit-line-heading">Credit line</h2>
        </div>
        <span className={styles.creditMark} aria-hidden="true"><ShieldCheck size={21} strokeWidth={1.6} /></span>
      </div>
      <Tabs<"borrow" | "repay"> value={actionTab} onValueChange={setActionTab} variant="segment" className={styles.tabs}>
        <TabsList className={styles.tabList} aria-label="Credit action">
          <TabsTrigger value="borrow" icon={<ArrowDownLeft size={16} aria-hidden="true" />} className={styles.tabTrigger} indicatorClassName={styles.tabIndicator}>Borrow</TabsTrigger>
          <TabsTrigger value="repay" icon={<ArrowUpRight size={16} aria-hidden="true" />} className={styles.tabTrigger} indicatorClassName={styles.tabIndicator}>Repay</TabsTrigger>
        </TabsList>
        <TabsContent key={actionTab} value={actionTab} className={styles.tabContent}>
          <div className={styles.amountSurface}>
            <div className={styles.amountLabel}>
              <label htmlFor="amount-input">
                {actionTab === "borrow" ? "Amount to borrow" : "Amount to repay"}
              </label>
              <span>Test USDC</span>
            </div>
            <div className={styles.amountField}>
              <span className={styles.dollar}>$</span>
              <input
                id="amount-input"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={actionTab === "borrow" ? amount : repayAmount}
                onChange={(event) =>
                  actionTab === "borrow"
                    ? setAmount(Number(event.target.value))
                    : setRepayAmount(Number(event.target.value))
                }
              />
              <span className={styles.currency}><i aria-hidden="true">$</i> USDC</span>
            </div>
            <div className={styles.availableAmount}>
              <span>{actionTab === "borrow" ? "Eligible borrowing" : "Maximum repayment"}</span>
              <strong>{pos ? usd(actionTab === "borrow" ? pos.borrowCapacityUsdc : repayMaximum) : "Loading"}</strong>
            </div>
          </div>
          <div className={styles.amountRange}>
            <div className={styles.rangeHeader}>
              <label htmlFor="credit-amount-slider">
                Adjust {actionTab === "borrow" ? "borrow" : "repayment"} amount
              </label>
              <output htmlFor="amount-input credit-amount-slider">
                {usd(sliderAmount)}
              </output>
            </div>
            <input
              id="credit-amount-slider"
              className={styles.rangeInput}
              type="range"
              min="0"
              max={sliderMaximum}
              step="0.01"
              value={sliderAmount}
              disabled={sliderMaximum <= 0}
              aria-valuetext={`${usd(sliderAmount)} of ${usd(sliderMaximum)} ${actionTab === "borrow" ? "eligible borrowing" : "available for repayment"}`}
              style={{ "--range-progress": `${sliderProgress}%` } as React.CSSProperties}
              onChange={(event) => setCurrentAmount(Number(event.target.value))}
            />
            <div className={styles.rangeScale} aria-hidden="true">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>Maximum</span>
            </div>
          </div>
          <div className={`credit-capacity ${styles.capacity}`}>
            <div>
              <span>{actionTab === "borrow" ? "Debt ceiling" : "Current debt"}</span>
              <strong>{actionTab === "borrow" ? usd(maxBorrowUsdc) : usd(pos?.debtUsdc)}</strong>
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
              {actionTab === "borrow"
                ? `Limited by ${maxLtvPct}% LTV, ${usd(maxBorrowUsdc)} total debt ceiling, liquidity and feed policy.`
                : "Repayment is limited by outstanding debt and wallet cash after the policy reserve."}
            </p>
          </div>
          <div className={`preview-box ${styles.positionPreview}`}>
            <h3><span className={styles.previewDot} aria-hidden="true" />Position preview</h3>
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
              className={`button button-primary full-button ${styles.submitButton}`}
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
              className={`button button-primary full-button ${styles.submitButton}`}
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
        </TabsContent>
      </Tabs>
      <p className="fine-print">
        TestLendingHub is a project-built Base Sepolia test contract. It is not
        Aave. Real Aave addresses are read-only references.
      </p>
    </Card>
  );
}
