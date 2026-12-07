"use client";

import { useTreasury } from "./treasury-provider";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { workspaceRoutes } from "./routes";
import EnvironmentNotice, { TestnetNotice, WeekendNavNotice } from "./environment-notice";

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
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <>
      <div className="workspace-topbar">
        <div className="workspace-toolbar">
          <span className="workspace-breadcrumb">AGENT CFO / WORKSPACE</span>
          <div className="workspace-notices">
            <TestnetNotice />
            <WeekendNavNotice />
          </div>
          <div className="top-status">
            <div className="sync-meta">
              <span className="sync-label">
                <span
                  className={`status-dot ${!connectionError && pos?.dataSource === "onchain" ? "green" : "amber"}`}
                  aria-hidden="true"
                />
                {connectionError
                  ? "Sync unavailable"
                  : pos?.dataSource === "onchain"
                    ? "Synced with Base Sepolia"
                    : pos?.dataSource === "simulation"
                      ? "Simulation data"
                      : "Connecting"}
              </span>
              <small>
                {connectionError
                  ? "Refresh treasury data to retry."
                  : lastSynced
                    ? `Updated ${lastSynced.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
                    : "Awaiting first sync"}
              </small>
            </div>
            <button
              className="sync-refresh button-primary"
              onClick={() => void refresh()}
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
              Refresh data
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
