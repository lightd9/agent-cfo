"use client";

import { useTreasury } from "./treasury-provider";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { workspaceRoutes } from "./routes";
import EnvironmentNotice, { TestnetNotice, WeekendNavNotice } from "./environment-notice";
import BrandMark from "../brand-mark";
import styles from "./workspace-header.module.css";

export default function WorkspaceHeader() {
  const {
    health,
    pos,
    connectionError,
    lastSynced,
    operatorToken,
    setOperatorToken,
    refresh,
  } = useTreasury();
  const pathname = usePathname();
  const route =
    workspaceRoutes.find((item) => item.href === pathname) ??
    workspaceRoutes[0];
  const heading = useRef<HTMLHeadingElement>(null);
  const syncLabel = connectionError
    ? "Sync unavailable"
    : pos?.dataSource === "onchain"
      ? "Synced with Base Sepolia"
      : pos?.dataSource === "simulation"
        ? "Simulation data"
        : "Connecting";
  const compactSyncLabel = connectionError
    ? "Offline"
    : pos?.dataSource === "onchain"
      ? "Synced"
      : pos?.dataSource === "simulation"
        ? "Preview"
        : "Connecting";
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <>
      <div className={`workspace-topbar ${styles.topbar}`}>
        <div className={`workspace-toolbar ${styles.toolbar}`}>
          <span className={`workspace-breadcrumb ${styles.breadcrumb}`}>
            <BrandMark size={18} />
            <span>AGENT CFO / WORKSPACE</span>
          </span>
          <div className={`workspace-notices ${styles.notices}`}>
            <TestnetNotice />
            <WeekendNavNotice />
          </div>
          <div className={`top-status ${styles.status}`}>
            <div className="sync-meta">
              <span
                className={`sync-label ${styles.syncLabel}`}
                role="status"
                aria-label={syncLabel}
              >
                <span
                  className={`status-dot ${!connectionError && pos?.dataSource === "onchain" ? "green" : "amber"}`}
                  aria-hidden="true"
                />
                <span className={styles.fullSyncLabel}>{syncLabel}</span>
                <span className={styles.compactSyncLabel} aria-hidden="true">
                  {compactSyncLabel}
                </span>
              </span>
              <small className={styles.timestamp}>
                {connectionError
                  ? "Refresh treasury data to retry."
                  : lastSynced
                    ? `Updated ${lastSynced.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
                    : "Awaiting first sync"}
              </small>
            </div>
            <button
              className={`sync-refresh button-primary ${styles.refresh}`}
              onClick={() => void refresh()}
              aria-label="Refresh treasury data"
              title="Refresh treasury data"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  d="M20 7v5h-5M4 17v-5h5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M6.1 7.2a7 7 0 0 1 11.55-1.5L20 8M4 16l2.35 2.3A7 7 0 0 0 17.9 16.8"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
              <span className={styles.refreshLabel}>Refresh data</span>
            </button>
          </div>
        </div>
        <EnvironmentNotice />
      </div>
      <div className="page-topline workspace-header workspace-route-heading">
        <div>
          <h1 tabIndex={-1} ref={heading}>
            {route.title}
          </h1>
          <p className="page-subtitle">{route.description}</p>
        </div>
      </div>
      {health?.mutationAuthenticationConfigured && (
        <details className="mobile-operator">
          <summary>Operator access</summary>
          <label>
            Operator access token
            <input
              aria-label="Mobile operator access token"
              type="password"
              autoComplete="off"
              value={operatorToken}
              onChange={(event) => setOperatorToken(event.target.value)}
            />
          </label>
          <p>
            Authorizes treasury actions. Use the API access token, never a
            wallet private key. Reloading clears it.
          </p>
        </details>
      )}
    </>
  );
}
