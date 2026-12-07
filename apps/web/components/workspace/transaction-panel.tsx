"use client";
import Link from "next/link";
import {
  useTreasury,
  EXPLORER,
  usd,
  shortTx,
  fmtTime,
} from "./treasury-provider";

export default function TransactionPanel() {
  const {
    pos,
    health,
    review,
    stockQuote,
    operationHistory,
    operation,
    confirmedActions,
    busy,
    reviewError,
    act,
    allocation,
    reviewRepayment,
    reviewDebtAfter,
    reviewStockRaw,
    reviewStockValue,
    reviewCollateralAfter,
    reviewPosition,
    reviewBlockedReason,
    reviewAmount,
    reviewHeading,
    reviewSequence,
    setReview,
    operatorToken,
    reconcileTreasury,
  } = useTreasury();

  return (
    <>
      {pos?.pendingExecution && (
        <section className="panel" role="status">
          <h2>Unresolved treasury transaction</h2>
          <p>
            {pos.pendingExecution.kind}: {usd(pos.pendingExecution.amountUsdc)}{" "}
            {pos.pendingExecution.kind === "supply" ? "collateral valuation in test USDC" : "test USDC"} · created {fmtTime(pos.pendingExecution.createdAt)}
          </p>
          <p>
            {pos.pendingExecution.txHash
              ? "Submitted; the service has not yet reconciled a confirmed receipt."
              : "Submission outcome is unknown. Check agent wallet history before retrying."}
          </p>
          {pos.pendingExecution.txHash &&
            /^0x[0-9a-fA-F]{64}$/.test(pos.pendingExecution.txHash) && (
              <a
                href={`${EXPLORER}/tx/${pos.pendingExecution.txHash}`}
                target="_blank"
                rel="noreferrer"
              >
                View submitted transaction
              </a>
            )}
          <p>The service checks the original journal and receipt, and can rebroadcast the same signed transaction. It does not authorize a new treasury operation.</p>
          <button className="button" disabled={!!busy || !!(health?.mutationAuthenticationConfigured && !operatorToken)} onClick={() => void reconcileTreasury()}>{busy === 'Reconcile original transaction' ? 'Checking original transaction…' : 'Reconcile original transaction'}</button>
          {health?.mutationAuthenticationConfigured && !operatorToken && <p>Enter the operator access token to reconcile this transaction.</p>}
        </section>
      )}
      {operation && (
        <section className="panel" aria-label="Latest treasury operation">
          <h2>Transaction record</h2>
          <p style={{ overflowWrap: "anywhere" }} role="status">
            {operation}
          </p>
          <ul>
            {confirmedActions.map((item) => (
              <li key={item.txHash}>
                {item.kind}
                {item.amountUsdc !== undefined
                  ? `: ${usd(item.amountUsdc)} test USDC`
                  : ""}{" "}
                · confirmed{" "}
                <a
                  href={`${EXPLORER}/tx/${item.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {shortTx(item.txHash)}
                </a>
              </li>
            ))}
          </ul>
          <Link href="/activity">Reconcile with activity</Link>
          <details>
            <summary>Previous requests in this browser</summary>
            <ul>
              {operationHistory.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </details>
        </section>
      )}
      {review && (
        <section
          className="panel"
          role="region"
          aria-label="Transaction review"
        >
          <h2 tabIndex={-1} ref={reviewHeading}>
            Review {review.label}
          </h2>
          {reviewError && <p role="alert">{reviewError}</p>}
          <p>{review.path === "/treasury/supply" ? "Asset: tNVDAc test stock" : review.path === "/borrowing/resume" ? "Policy change: resume borrowing" : "Asset: test USDC"} · Base Sepolia</p>
          {(review.path === "/borrow" || review.path === "/repay") && (
            <p>Amount: {usd(reviewAmount)} test USDC</p>
          )}
          <p>
            Treasury account: {health?.treasuryAddress ?? health?.agentWallet ?? "Unavailable"} · Hub:{" "}
            {health?.testLendingHub ?? "Unavailable"}
          </p>
          <p>
            {review.path === "/borrowing/resume"
              ? "Resumes the application borrowing policy after current market, NAV and LTV checks. A separate borrowing review is required to take a loan."
              : review.path === "/treasury/supply"
                ? "Source: treasury account’s existing tNVDAc. Destination: lending hub as posted collateral."
              : review.path === "/borrow"
              ? "Source: lending hub. Destination: agent wallet."
              : review.path === "/treasury/allocate"
                ? "Source: treasury account. Destinations: lending hub for repayment and test stock desk for eligible stock allocation."
                : "Source: treasury account. Destination: lending hub for debt repayment."}
          </p>
          <p>
            Current debt {usd(reviewPosition?.debtUsdc)} · Current LTV{" "}
            {reviewPosition
              ? reviewPosition.collateralUsdc > 0
                ? `${((reviewPosition.debtUsdc / reviewPosition.collateralUsdc) * 100).toFixed(2)}%`
                : reviewPosition.debtUsdc > 0
                  ? "Unbounded"
                  : "0%"
              : "Unavailable"}{" "}
            · Policy reserve {usd(reviewPosition?.reserveUsdc)} remains
            earmarked.
          </p>
          <p>
            Estimated debt after: {usd(reviewDebtAfter)} · LTV after:{" "}
            {reviewPosition && reviewDebtAfter !== null && reviewCollateralAfter !== null
              ? reviewCollateralAfter > 0
                ? `${((reviewDebtAfter / reviewCollateralAfter) * 100).toFixed(2)}%`
                : reviewDebtAfter > 0
                  ? "Unbounded"
                  : "0%"
              : "Unavailable"}
            . Repayment: {review.path === "/friday-derisk" ? "up to " : ""}{usd(reviewPosition ? reviewRepayment : null)} test
            USDC.
          </p>
          {review.path === "/friday-derisk" && <p>Reviewed target: {Number((review.body as { targetLtvBps?: number })?.targetLtvBps ?? 0) / 100}% LTV. The service repays the current required amount, up to the displayed limit. A changed target or larger required repayment needs a new review.</p>}
          {review.path === "/treasury/supply" && <p>Raw tNVDAc units to supply: <span style={{ overflowWrap: "anywhere" }}>{reviewStockRaw}</span>. Estimated Sepolia collateral value supplied: {usd(reviewStockValue)}; posted collateral after: {usd(reviewCollateralAfter)}. The lending hub confirms the posted collateral using its current mirrored feed.</p>}
          {review.path === "/treasury/allocate" && allocation && (
            <p>
              Estimated stock spend: {usd(allocation.stock)}. Remaining debt
              allocation: {usd(allocation.pendingDebt)}; remaining stock
              allocation: {usd(allocation.pendingStock)}.{" "}
              {!health?.stockDeskConfigured
                ? "Stock desk unavailable: stock stays pending."
                : "Stock execution also requires sufficient desk inventory and a valid NAV; contract checks can leave it pending."}
            </p>
          )}
          {review.path === "/treasury/allocate" && (
            <p>
              {stockQuote
                ? `Stock quote ${fmtTime(stockQuote.quotedAt)}, expires ${fmtTime(stockQuote.expiresAt)}: ${stockQuote.stock.reason} Expected stock spend ${usd(stockQuote.stock.eligible ? stockQuote.stockAmountUsdc : 0)}; raw tokens ${stockQuote.stock.eligible ? stockQuote.stock.stockRaw : "0"}.`
                : "Stock execution quote unavailable. Stock outcome is unverified; refresh review before executing."}
            </p>
          )}
          {review.path === "/treasury/allocate" && (
            <p>
              Allocation repays debt first using cash above reserve. Stock
              purchases use remaining eligible cash; unavailable desk or
              insufficient funds leave amounts pending. Live balances and
              interest are rechecked by the service.
            </p>
          )}
          <button
            className="button button-primary"
            disabled={!!busy || !!reviewBlockedReason}
            aria-describedby={
              reviewBlockedReason ? "review-blocked-reason" : undefined
            }
            onClick={() =>
              void act(review.label, review.path, review.body, true)
            }
          >
            Confirm execution
          </button>
          {reviewBlockedReason && (
            <p id="review-blocked-reason" role="status">
              {reviewBlockedReason}
            </p>
          )}
          <button
            className="inline-button"
            onClick={() => {
              reviewSequence.current++;
              setReview(null);
            }}
          >
            Cancel
          </button>
        </section>
      )}
    </>
  );
}
