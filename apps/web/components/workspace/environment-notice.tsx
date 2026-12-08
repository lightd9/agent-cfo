"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTreasury, fmtTime } from "./treasury-provider";

function NoticeIcon({ warning = false }: { warning?: boolean }) {
  return (
    <svg
      className="notice-icon"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="9" />
      {warning ? (
        <>
          <path d="M12 7v6" />
          <path d="M12 17h.01" />
        </>
      ) : (
        <>
          <path d="M12 11v6" />
          <path d="M12 7h.01" />
        </>
      )}
    </svg>
  );
}

function NoticeDisclosure({
  label,
  accessibleLabel,
  compactLabel,
  className,
  children,
  interactive = false,
}: {
  label: string;
  accessibleLabel?: string;
  compactLabel?: string;
  className?: string;
  children: React.ReactNode;
  interactive?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = !dismissed && (hovered || focused || pinned);
  const dismiss = useCallback(() => {
    setHovered(false);
    setFocused(false);
    setPinned(false);
    setDismissed(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) dismiss();
    };
    const dismissEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (interactive && container.current?.contains(document.activeElement)) {
          trigger.current?.focus();
        }
        dismiss();
      }
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissEscape);
    };
  }, [open, dismiss, interactive]);

  return (
    <div
      className={`weekend-nav-notice${className ? ` ${className}` : ""}`}
      ref={container}
      onMouseEnter={() => {
        setHovered(true);
        setDismissed(false);
      }}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => {
        setFocused(true);
        setDismissed(false);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <button
        className="weekend-nav-trigger"
        ref={trigger}
        type="button"
        aria-label={accessibleLabel ?? label}
        title={accessibleLabel ?? label}
        aria-describedby={interactive ? undefined : descriptionId}
        aria-controls={descriptionId}
        aria-expanded={open}
        onClick={() => {
          if (pinned) dismiss();
          else {
            setPinned(true);
            setDismissed(false);
          }
        }}
      >
        {compactLabel ? (
          <>
            <span className="notice-full-label">{label}</span>
            <span className="notice-compact-label" aria-hidden="true">
              {compactLabel}
            </span>
          </>
        ) : (
          label
        )}
      </button>
      <div
        className="weekend-nav-popover"
        id={descriptionId}
        role={interactive ? "region" : "tooltip"}
        aria-label={interactive ? accessibleLabel ?? label : undefined}
        hidden={!open}
      >
        {children}
      </div>
    </div>
  );
}

export function TestnetNotice() {
  const { isTestnet } = useTreasury();
  if (!isTestnet) return null;

  return (
    <NoticeDisclosure
      className="testnet-nav-notice"
      label="Testnet execution · Base Sepolia"
      accessibleLabel="Testnet execution · Base Sepolia"
      compactLabel="Testnet · Base Sepolia"
      interactive
    >
      <p>
        tNVDAc is a test B20 token and the lending hub is a project-built
        testnet mirror. Mainnet NVDAc/NAV is read-only telemetry; no mainnet
        funds move.
      </p>
      <p>
        <a
          href="https://docs.base.org/get-started/get-funds#testnet-base-sepolia"
          target="_blank"
          rel="noreferrer"
        >
          Get test funds ↗
        </a>
      </p>
    </NoticeDisclosure>
  );
}

export function WeekendNavNotice() {
  const { pos, navTime, navStale } = useTreasury();
  if (!pos?.weekendFreeze && !pos?.weekendBorrowPaused && !pos?.weekendDeriskWindow) return null;

  return (
    <NoticeDisclosure
      label="Borrowing is paused by weekend or frozen NAV policy"
      accessibleLabel="Borrowing is paused by weekend or frozen NAV policy"
      compactLabel="Policy pause"
    >
      <p>New borrowing pauses on weekends. Repayment remains available.</p>
      <p>NAV last updated {navTime ? fmtTime(navTime.toISOString()) : "—"}.</p>
      {(navStale || pos.mirroredFeedStale) && (
        <p>
          Valuation is stale. An updated valuation is required before new
          borrowing.
        </p>
      )}
    </NoticeDisclosure>
  );
}
export default function EnvironmentNotice() {
  const {
    pos,
    status,
    statusError,
    lastSynced,
    snapshotStale,
    errorBanner,
  } = useTreasury();

  return (
    <>
      {pos?.mirroredFeedStale && (
        <div className="freeze-notice stale-notice" role="alert">
          <NoticeIcon warning />
          <div className="notice-copy">
            <strong>Mirrored NAV is stale</strong>
            <span>
              Collateral and risk values use the last observed NAV; borrowing is
              disabled. Repayment remains available.
            </span>
          </div>
          <span className="feed-badge stale">STALE</span>
        </div>
      )}
      {statusError && status && (
        <div
          className="error-banner"
          role="alert"
          ref={errorBanner}
          tabIndex={-1}
        >
          <NoticeIcon warning />
          <div className="notice-copy">{status}</div>
        </div>
      )}
      {snapshotStale && (
        <div className="notice snapshot-notice" role="status">
          <NoticeIcon warning />
          <div className="notice-copy">
            <strong>Last known treasury snapshot</strong>
            <span>
              Snapshot from {lastSynced?.toLocaleString() ?? "an earlier sync"}.
              Values are stale; treasury actions are paused.
            </span>
          </div>
          <span className="feed-badge stale">STALE</span>
        </div>
      )}
    </>
  );
}
