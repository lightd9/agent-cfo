"use client";

import { useTreasury, usd, fmtTime } from "./treasury-provider";
import { Card } from "../motion/card";
import { ChartCandlestick, CircleDollarSign } from "lucide-react";

function AssetLabel({
  kind,
  children,
}: {
  kind: "stock" | "stablecoin";
  children: string;
}) {
  const Icon = kind === "stock" ? ChartCandlestick : CircleDollarSign;
  return (
    <span className="asset-label" data-asset={kind}>
      <Icon
        className="asset-label-icon"
        size={16}
        strokeWidth={1.8}
        aria-hidden="true"
        focusable="false"
      />
      <span>{children}</span>
    </span>
  );
}

export default function HoldingsPanel() {
  const { pos, health, reserveTarget, reserveCoverage, navTime, busy, act, isTestnet, actionsLocked, actionReason } = useTreasury();
  const hasStock = !!pos?.tNvdacWalletRaw && /^[1-9]\d*$/.test(pos.tNvdacWalletRaw);
  const hasValuation = pos?.tNvdacWalletValueUsdc != null && Number.isFinite(pos.tNvdacWalletValueUsdc) && pos.tNvdacWalletValueUsdc > 0;

  return (
    <Card className="panel treasury-panel" role="region" aria-labelledby="holdings-heading">
      <div className="section-heading">
        <div>
          <span className="eyebrow">PORTFOLIO</span>
          <h2 id="holdings-heading">Holdings &amp; reserve</h2>
        </div>
        <span className="source-pill">
          {!pos
            ? "Awaiting data"
            : pos.dataSource === "onchain"
              ? "Chain position"
              : "Simulation data"}
        </span>
      </div>
      <p className="panel-intro">
        Deposited collateral and wallet assets are shown separately by location.
      </p>
      <div className="activity-table-wrap">
        <table className="activity-table">
          <caption>
            Holdings by location — values are not interchangeable
          </caption>
          <thead>
            <tr>
              <th>Asset</th>
              <th>Location</th>
              <th>Quantity / value</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <AssetLabel kind="stock">tNVDAc test collateral</AssetLabel>
              </td>
              <td>Deposited in custom lending hub</td>
              <td>{usd(pos?.collateralUsdc)} valuation</td>
            </tr>
            <tr>
              <td>
                <AssetLabel kind="stock">tNVDAc test stock</AssetLabel>
              </td>
              <td>{health?.treasuryAddress ? "Treasury contract" : "Agent wallet"}</td>
              <td>
                {pos?.tNvdacWalletUi == null
                  ? "Unavailable"
                  : `${pos.tNvdacWalletUi.toFixed(4)} tokens`} · {usd(pos?.tNvdacWalletValueUsdc)} Sepolia valuation
              </td>
            </tr>
            <tr>
              <td>
                <AssetLabel kind="stablecoin">Test USDC</AssetLabel>
              </td>
              <td>{health?.treasuryAddress ? "Treasury contract" : "Agent wallet"}</td>
              <td>{usd(pos?.walletUsdc)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="pending-allocation"><h3>Supply wallet stock as collateral</h3><p>Move existing tNVDAc from the treasury account into the lending hub. Posted collateral increases only after a confirmed supply transaction.</p><p>Available raw units: <span style={{ overflowWrap: "anywhere" }}>{pos?.tNvdacWalletRaw ?? "Unavailable"}</span></p><button className="button" disabled={!!busy || !isTestnet || actionsLocked || !hasStock || !!pos?.mirroredFeedStale || !hasValuation} onClick={() => void act("Supply wallet stock", "/treasury/supply", { stockRaw: pos!.tNvdacWalletRaw })}>Review supplying available stock</button><p className="action-helper" role="status">{actionReason || (!hasStock ? "No wallet stock is available to supply." : pos?.mirroredFeedStale || !hasValuation ? "A fresh positive Sepolia valuation is required." : "Review the exact stock quantity and collateral valuation before supplying.")}</p></div>
      <div className="portfolio-summary">
        <div>
          <span>Reference NAV · mainnet</span>
          <strong>
            {pos?.nav?.navPriceUsd ? usd(pos.nav.navPriceUsd) : "—"}
          </strong>
        </div>
        <div>
          <span>tNVDAc UI multiplier · Sepolia</span>
          <strong>×{pos?.tNvdacUiMultiplier?.toFixed(6) ?? "—"}</strong>
        </div>
        <div>
          <span>Feed updated</span>
          <strong>{navTime ? fmtTime(navTime.toISOString()) : "—"}</strong>
        </div>
      </div>
      <div className="panel-divider" />
      <div className="section-heading compact">
        <div>
          <span className="eyebrow">OPERATING RESERVE</span>
          <h3>Reserved by policy</h3>
        </div>
        <span className="reserve-target">Target {usd(reserveTarget)}</span>
      </div>
      <div className="reserve-row">
        <div className="reserve-copy">
          <strong>{usd(pos?.reserveUsdc)}</strong>
          <span>Revenue earmarked by policy · accounting record</span>
        </div>
        <span className="reserve-percent">
          {pos ? `${reserveCoverage.toFixed(0)}%` : "Unavailable"}
        </span>
      </div>
      <div className="reserve-track">
        <span style={{ width: `${reserveCoverage}%` }} />
      </div>
      <p className="panel-note">
        This is an allocation earmark, not a separate wallet or escrow. The
        agent’s spend controls cannot use it for stock purchases.
      </p>
    </Card>
  );
}
