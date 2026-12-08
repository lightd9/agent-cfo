"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import {
  connectBrowserWallet,
  forgetWalletAccount,
  readRememberedWalletAccount,
  rememberWalletAccount,
  selectedWalletAccount,
  type BrowserWalletProvider,
} from "../../lib/wallet-connection";
import { EXPLORER, shortAddr } from "./treasury-provider";
import styles from "./compact-navigation.module.css";

function browserProvider() {
  return (window as unknown as { ethereum?: BrowserWalletProvider }).ethereum;
}

function WalletIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M19 7H5a2 2 0 0 1 0-4h13v4M4 7v12a2 2 0 0 0 2 2h14V7M20 11h-5v6h5M16 14h1"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function WalletMenu({
  executionWallet,
}: {
  executionWallet?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState<string | null>(null);
  const [rememberedAccount, setRememberedAccount] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [popupPosition, setPopupPosition] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const pathname = usePathname();
  const removeProviderListeners = useRef<() => void>(() => {});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const connectRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const active = useRef(true);
  const requestPending = useRef(false);
  const accountVersion = useRef(0);
  const providerRef = useRef<BrowserWalletProvider | undefined>(undefined);
  const popupId = useId();
  const headingId = `${popupId}-heading`;
  const noteId = `${popupId}-note`;
  const validExecutionWallet = selectedWalletAccount([executionWallet]);

  useEffect(() => {
    try {
      setRememberedAccount(readRememberedWalletAccount(window.localStorage));
    } catch {
      setRememberedAccount(null);
    }
  }, []);

  const saveAccount = useCallback((value: string) => {
    try {
      if (rememberWalletAccount(window.localStorage, value))
        setRememberedAccount(value);
    } catch {
      // Storage access can be disabled; the current provider state still works.
    }
  }, []);

  const clearRememberedAccount = useCallback(() => {
    try {
      forgetWalletAccount(window.localStorage);
      setRememberedAccount(null);
    } catch {
      setError("This browser could not clear the saved wallet address.");
    }
  }, []);

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus)
      requestAnimationFrame(() =>
        triggerRef.current?.focus({ preventScroll: true }),
      );
  }, []);

  const bindProvider = useCallback(
    (provider: BrowserWalletProvider | undefined) => {
      const valid =
        typeof provider?.request === "function" ? provider : undefined;
      if (valid === providerRef.current) return valid;
      removeProviderListeners.current();
      removeProviderListeners.current = () => {};
      providerRef.current = valid;
      const version = ++accountVersion.current;
      setAccount(null);
      if (!valid) return undefined;
      const onAccounts = (accounts: unknown) => {
        if (!active.current || providerRef.current !== valid) return;
        accountVersion.current++;
        const selected = selectedWalletAccount(accounts);
        setAccount(selected);
        if (selected) saveAccount(selected);
        setError(
          Array.isArray(accounts) && accounts.length && !selected
            ? "Your wallet returned an invalid EVM account. Select an account and reconnect."
            : "",
        );
      };
      const onDisconnect = () => {
        if (!active.current || providerRef.current !== valid) return;
        accountVersion.current++;
        setAccount(null);
        setError("Browser wallet disconnected. Connect it again when ready.");
      };
      try {
        valid.on?.("accountsChanged", onAccounts);
        valid.on?.("disconnect", onDisconnect);
      } catch {
        /* Request-only providers can still connect. */
      }
      removeProviderListeners.current = () => {
        try {
          valid.removeListener?.("accountsChanged", onAccounts);
          valid.removeListener?.("disconnect", onDisconnect);
        } catch {
          /* An extension can disappear while the workspace is open. */
        }
      };
      void Promise.resolve()
        .then(() => valid.request({ method: "eth_accounts" }))
        .then((accounts) => {
          if (
            active.current &&
            providerRef.current === valid &&
            accountVersion.current === version
          ) {
            const selected = selectedWalletAccount(accounts);
            setAccount(selected);
            if (selected) saveAccount(selected);
          }
        })
        .catch(() => {
          /* Only explicit Connect reports permission errors. */
        });
      return valid;
    },
    [saveAccount],
  );

  useEffect(() => {
    active.current = true;
    const attach = () => {
      bindProvider(browserProvider());
    };
    attach();
    window.addEventListener("ethereum#initialized", attach);
    return () => {
      active.current = false;
      accountVersion.current++;
      removeProviderListeners.current();
      removeProviderListeners.current = () => {};
      providerRef.current = undefined;
      window.removeEventListener("ethereum#initialized", attach);
    };
  }, [bindProvider, saveAccount]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = rootRef.current?.getBoundingClientRect();
      const popup = popupRef.current;
      if (!anchor || !popup) return;
      const width = Math.min(280, window.innerWidth - 24);
      const left = Math.max(
        12,
        Math.min(anchor.left, window.innerWidth - width - 12),
      );
      const height = popup.offsetHeight;
      const above = anchor.top - height - 8;
      const top = Math.max(
        12,
        above >= 12
          ? above
          : Math.min(anchor.bottom + 8, window.innerHeight - height - 12),
      );
      setPopupPosition((previous) =>
        previous?.top === top &&
        previous?.left === left &&
        previous?.width === width
          ? previous
          : { top, left, width },
      );
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    const observer = new ResizeObserver(updatePosition);
    if (popupRef.current) observer.observe(popupRef.current);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const focusFrame = requestAnimationFrame(() => {
      (connectRef.current?.disabled
        ? closeRef.current
        : connectRef.current
      )?.focus();
    });
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target) &&
        !popupRef.current?.contains(event.target)
      )
        close(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target) &&
        !popupRef.current?.contains(event.target)
      )
        close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  async function connect() {
    if (requestPending.current) return;
    requestPending.current = true;
    setConnecting(true);
    setError("");
    const provider = bindProvider(browserProvider());
    const version = ++accountVersion.current;
    try {
      const connected = await connectBrowserWallet(provider);
      if (active.current && version === accountVersion.current) {
        setAccount(connected);
        saveAccount(connected);
      }
    } catch (cause) {
      if (active.current && version === accountVersion.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not connect the browser wallet.",
        );
    } finally {
      requestPending.current = false;
      if (active.current) setConnecting(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className={`wallet-menu ${styles.wallet}`}
      data-open={open ? "true" : "false"}
    >
      <div className="wallet-row">
        <span className="avatar" aria-hidden="true">
          {account ? "BW" : "AC"}
        </span>
        <span className="wallet-copy">
          <strong>{account ? "Browser wallet" : "Treasury account"}</strong>
          <small>
            {account
              ? shortAddr(account)
              : validExecutionWallet
                ? shortAddr(validExecutionWallet)
                : "Not connected"}
          </small>
        </span>
        <button
          ref={triggerRef}
          className={`wallet-menu-trigger ${styles.trigger}`}
          type="button"
          aria-label={open ? "Close wallet menu" : "Open wallet menu"}
          aria-expanded={open}
          aria-controls={popupId}
          aria-haspopup="dialog"
          title={
            open
              ? "Close wallet menu"
              : account
                ? "View connected wallet"
                : rememberedAccount
                  ? "Reconnect last used wallet"
                  : "Connect wallet or view account"
          }
          onClick={() => (open ? close() : setOpen(true))}
        >
          <span className={styles.compactWalletIcon}>
            <WalletIcon />
            {account && <i className={styles.connectedDot} />}
          </span>
          <svg
            className={styles.desktopWalletIcon}
            width="16"
            height="20"
            viewBox="0 0 16 20"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="m4 7 4-4 4 4M4 13l4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      {open &&
        createPortal(
          <div
            ref={popupRef}
            style={{
              ...popupPosition,
              visibility: popupPosition ? "visible" : "hidden",
            }}
            id={popupId}
            className={`wallet-popover ${styles.popup}`}
            role="dialog"
            aria-labelledby={headingId}
            aria-describedby={noteId}
            data-open="true"
          >
            <div className="wallet-popover-header">
              <h2 id={headingId} className="wallet-popover-heading">
                Wallet
              </h2>
              <button
                ref={closeRef}
                className={`wallet-popover-close ${styles.closeButton}`}
                type="button"
                aria-label="Close wallet menu"
                onClick={() => close()}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="m5 5 10 10M15 5 5 15"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            <button
              ref={connectRef}
              className="wallet-menu-item"
              type="button"
              disabled={connecting || !!account}
              onClick={() => void connect()}
            >
              <WalletIcon />
              {connecting
                ? "Connecting…"
                : account
                  ? "Browser wallet connected"
                  : rememberedAccount
                    ? "Reconnect last used wallet"
                    : "Connect wallet"}
            </button>
            {account && (
              <p className="wallet-menu-address">
                <span>Browser wallet</span>
                <code>{account}</code>
              </p>
            )}
            {!account && rememberedAccount && (
              <div className={styles.rememberedWallet}>
                <p className="wallet-menu-address">
                  <strong>Last used browser wallet</strong>
                  <code>{rememberedAccount}</code>
                  <small>This address is saved on this device; the wallet is not connected.</small>
                </p>
                <button
                  type="button"
                  className={styles.forgetWallet}
                  onClick={clearRememberedAccount}
                >
                  Forget saved address
                </button>
              </div>
            )}
            {error && (
              <p className="wallet-menu-error" role="alert">
                {error}
              </p>
            )}
            <p id={noteId} className="wallet-menu-note">
              Connecting a wallet does not authorize treasury actions.
            </p>
            {validExecutionWallet && (
              <a
                className="wallet-menu-item wallet-menu-explorer"
                href={`${EXPLORER}/address/${validExecutionWallet}`}
                target="_blank"
                rel="noreferrer"
              >
                <WalletIcon />
                <span>
                  Treasury account
                  <small>
                    {shortAddr(validExecutionWallet)} · Base Sepolia
                  </small>
                </span>
                <span aria-hidden="true">↗</span>
              </a>
            )}
            <Link
              href="/"
              className="wallet-menu-item"
              onClick={() => close(false)}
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
                  d="M9 5H5v14h4M13 8l4 4-4 4M9 12h12"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Back
            </Link>
          </div>,
          document.body,
        )}
    </div>
  );
}
