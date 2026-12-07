"use client";

import { useTreasury, EXPLORER, shortAddr, usd } from "./treasury-provider";

export default function MandatePanel() {
  const { health, maxBorrowUsdc, maxLtvPct, reserveFloorUsdc } = useTreasury();

  return (
    <section className="panel mandate-panel" id="mandate">
      <div className="section-heading">
        <div>
          <span className="eyebrow">AGENT PERMISSIONS</span>
          <h2>Mandate &amp; deployment</h2>
        </div>
        <span className="locked-pill">{!health ? "CHECKING MANDATE" : health.mandateEnforced ? "ONCHAIN MANDATE" : health.treasuryAddress ? "MANDATE UNVERIFIED" : "APPLICATION CHECKS ONLY"}</span>
      </div>
      <p className="panel-intro">
        {!health ? "Checking treasury mandate and deployment…" : health.mandateEnforced ? "The verified treasury contract enforces its mandate onchain. Review the operating limits and deployment before authorizing a transaction." : health.treasuryAddress ? "Treasury mandate verification failed. Execution is paused until the contract and operator configuration are verified." : health.executionReady ? "Legacy execution is explicitly enabled with application checks only. The execution wallet can act outside the service. Deploy a treasury vault to enforce the mandate onchain." : "Application checks only; vault deployment required. Treasury execution is paused until a verified treasury vault is configured."}
      </p>
      {health?.mandateError && <p role="alert">{health.mandateError}</p>}
      <div className="mandate-grid">
        <div className="mandate-item">
          <span>Borrow limit</span>
          <strong>{usd(maxBorrowUsdc)} max</strong>
        </div>
        <div className="mandate-item">
          <span>Weekday LTV ceiling</span>
          <strong>{maxLtvPct}%</strong>
        </div>
        <div className="mandate-item">
          <span>Warning threshold</span>
          <strong>50%</strong>
        </div>
        <div className="mandate-item">
          <span>De-risk alert threshold</span>
          <strong>60%</strong>
        </div>
        <div className="mandate-item">
          <span>{health?.mandateEnforced ? "Vault reserve floor" : "Reserve target"}</span>
          <strong>{usd(reserveFloorUsdc)}</strong>
        </div>
        <div className="mandate-item">
          <span>Weekend borrowing</span>
          <strong>Paused</strong>
        </div>
      </div>
      <details className="contract-details">
        <summary>Base Sepolia contracts &amp; data sources</summary>
        <div className="contract-list">
          {[
            ["Treasury mandate contract", health?.treasuryAddress],
            ["Operator signing wallet", health?.operatorWallet ?? health?.agentWallet],
            ["Treasury owner wallet", health?.ownerWallet],
            ["tNVDAc test token", health?.tNvdac],
            ["TestLendingHub · custom mirror", health?.testLendingHub],
            ["MirroredNavFeed", health?.mirroredNavFeed],
            ["TestStockDesk", health?.testStockDesk],
          ].map(([label, address]) => (
            <div key={label as string}>
              <span>{label}</span>
              {address ? (
                <a
                  href={`${EXPLORER}/address/${address}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {shortAddr(address)} ↗
                </a>
              ) : (
                <span className="not-configured">Not configured</span>
              )}
            </div>
          ))}
        </div>
        <p>
          Mainnet NVDAc price and multiplier are read-only telemetry from the
          Coinbase Tokenized Stocks API. Testnet account balances and lending
          positions are read from Base Sepolia.
        </p>
      </details>
    </section>
  );
}
