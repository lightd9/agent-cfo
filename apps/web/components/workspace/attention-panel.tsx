"use client";
import Link from "next/link";
import { Card } from "../motion/card";
import { useTreasury, usd } from "./treasury-provider";

export default function AttentionPanel() {
  const { pos, connectionError, refresh, pendingDebt, pendingStock, vaultBorrowPaused } =
    useTreasury();

  return (
    <Card
      className="panel overview-attention"
      role="region"
      aria-labelledby="attention-heading"
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">NEXT DECISION</span>
          <h2 id="attention-heading">Attention</h2>
        </div>
      </div>
      <div className="attention-copy">
        <p className="attention-lead">
          {connectionError ||
            (!pos
              ? "Connecting to treasury data…"
              : vaultBorrowPaused
                ? "The treasury owner paused borrowing onchain. Repayments remain available."
              : pos.mirroredFeedStale || pos.borrowingFeedStale
                ? "Updated valuation required before borrowing."
                : pos.weekendFreeze || pos.weekendBorrowPaused || pos.weekendDeriskWindow
                  ? "Borrowing is paused by the weekend or frozen NAV policy."
                  : "Review pending allocations and credit before execution.")}
        </p>
        <p className="attention-detail">
          Pending allocations:{" "}
          <strong>{pos ? usd(pendingDebt + pendingStock) : "Loading"}</strong>.
          These earmarks overlap wallet cash and are not additional assets.
        </p>
      </div>
      <div className="attention-actions">
        <Link className="button button-primary" href="/credit">
          Review credit
        </Link>
        <Link className="button" href="/earnings">
          Review earnings
        </Link>
        <button className="inline-button" onClick={() => void refresh()}>
          Refresh data
        </button>
      </div>
    </Card>
  );
}
