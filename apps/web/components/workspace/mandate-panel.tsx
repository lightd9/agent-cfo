"use client";

import { useTreasury, EXPLORER, shortAddr, usd } from "./treasury-provider";
import { useRef, useState } from "react";
import { Card } from "../motion/card";
import {
  MorphPopover,
  MorphPopoverContent,
  MorphPopoverTrigger,
} from "../motion/popover-morph";
import styles from "./controls.module.css";

export default function MandatePanel() {
  const { health, maxBorrowUsdc, maxLtvPct, reserveFloorUsdc } = useTreasury();
  const [contractsOpen, setContractsOpen] = useState(false);
  const contractsTrigger = useRef<HTMLButtonElement>(null);
  const closeContracts = () => {
    setContractsOpen(false);
    contractsTrigger.current?.focus();
  };

  return (
    <Card className="panel mandate-panel" id="mandate" role="region" aria-labelledby="mandate-title">
      <div className="section-heading">
        <div>
          <span className="eyebrow">AGENT PERMISSIONS</span>
          <h2 id="mandate-title">Mandate &amp; deployment</h2>
        </div>
        <span className="locked-pill">{!health ? "CHECKING MANDATE" : health.mandateEnforced ? "ONCHAIN MANDATE" : health.treasuryAddress ? "MANDATE UNVERIFIED" : "APPLICATION CHECKS ONLY"}</span>
      </div>
      <p className="panel-intro">
        {!health ? "Checking treasury mandate and deployment…" : health.mandateEnforced ? "The verified treasury contract enforces its mandate onchain. Review the operating limits and deployment before authorizing a transaction." : health.treasuryAddress ? "Treasury mandate verification failed. Execution is paused until the contract and operator configuration are verified." : health.executionReady ? "Legacy execution is explicitly enabled with application checks only. The execution wallet can act outside the service. Deploy a treasury vault to enforce the mandate onchain." : "Application checks only; vault deployment required. Treasury execution is paused until a verified treasury vault is configured."}
      </p>
      {health?.mandateError && <p role="alert">{health.mandateError}</p>}
      <div className={`mandate-grid ${styles.mandateCards}`}>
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
      <MorphPopover open={contractsOpen} onOpenChange={setContractsOpen} className={styles.contractDropdown}>
        <MorphPopoverTrigger>
          <button type="button" ref={contractsTrigger} className={styles.contractButton}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-12-2 16" /></svg>
            <span>Base Sepolia contracts &amp; data sources</span>
            <svg className={styles.chevron} data-open={contractsOpen} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        </MorphPopoverTrigger>
        <MorphPopoverContent align="start" className={styles.contractPopover}>
          <div className={styles.popoverHeader}>
            <div><span className={styles.popoverEyebrow}>BASE SEPOLIA · 84532</span><h3>Contracts &amp; data sources</h3></div>
            <button type="button" className={styles.closeButton} onClick={closeContracts} aria-label="Close contracts and data sources"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg></button>
          </div>
        <div className={`contract-list ${styles.contractList}`}>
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
        <p className={styles.dataSourceNote}>
          Mainnet NVDAc price and multiplier are read-only telemetry from the
          Coinbase Tokenized Stocks API. Testnet account balances and lending
          positions are read from Base Sepolia.
        </p>
        </MorphPopoverContent>
      </MorphPopover>
    </Card>
  );
}
