"use client";

import { useTreasury, usd } from "./treasury-provider";
import { Card } from "../motion/card";

export default function CashBoundaries() {
  const { pos, pendingDebt, pendingStock } = useTreasury();

  return (
    <Card
      className="panel cash-boundaries"
      role="region"
      aria-labelledby="cash-boundaries-heading"
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">CASH ACCOUNTING</span>
          <h2 id="cash-boundaries-heading">Cash boundaries</h2>
        </div>
      </div>
      <p className="panel-intro">
        One wallet balance, with policy earmarks and execution limits.
      </p>
      <dl>
        <dt>Observed wallet cash</dt>
        <dd>{pos?.walletUsdc == null ? "Unavailable" : usd(pos.walletUsdc)}</dd>
        <dt>Reserved by policy (within wallet cash)</dt>
        <dd>{pos ? usd(pos.reserveUsdc) : "Loading"}</dd>
        <dt>Pending allocations (overlap wallet cash)</dt>
        <dd>{pos ? usd(pendingDebt + pendingStock) : "Loading"}</dd>
        <dt>Cash above reserve</dt>
        <dd>
          {pos?.eligibleCashUsdc == null
            ? "Unavailable"
            : usd(pos.eligibleCashUsdc)}
        </dd>
      </dl>
      <p className="panel-note">
        Amounts are not additive. Execution is limited by pending earmarks, debt
        and desk availability. Reserve is an accounting constraint, not escrow
        or guaranteed protection.
      </p>
      <p className="panel-note">
        Wallet stock:{" "}
        {pos?.tNvdacWalletUi == null
          ? "Unavailable"
          : `${pos.tNvdacWalletUi.toFixed(4)} tNVDAc`}
        . Separate from deposited collateral.
      </p>
    </Card>
  );
}
