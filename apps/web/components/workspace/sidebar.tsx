"use client";
import Link from "next/link";
import { useTreasury } from "./treasury-provider";
import { usePathname } from "next/navigation";
import { workspaceRoutes } from "./routes";
import { NavIcon } from "./nav-icon";
import WalletMenu from "./wallet-menu";
import styles from "./compact-navigation.module.css";

export default function Sidebar() {
  const { health, operatorToken, setOperatorToken } = useTreasury();
  const pathname = usePathname();

  return (
    <aside className={`sidebar ${styles.sidebar}`}>
      <div className="sidebar-topline" aria-hidden="true" />
      <nav
        className="side-nav"
        aria-label="Main navigation"
        style={
          {
            "--active-index": Math.max(
              0,
              workspaceRoutes.findIndex((route) => pathname === route.href),
            ),
          } as React.CSSProperties
        }
      >
        <span className="side-nav-highlight" aria-hidden="true" />
        {workspaceRoutes.map((route) => (
          <Link
            key={route.href}
            href={route.href}
            aria-label={route.label}
            aria-current={pathname === route.href ? "page" : undefined}
            title={route.label}
          >
            <NavIcon kind={route.key} />
            <span className={styles.routeLabel}>{route.label}</span>
          </Link>
        ))}
      </nav>
      <div className="sidebar-spacer" />
      <section className="network-card" aria-label="Workspace environment">
        <div className="network-heading">
          <svg
            className="network-symbol"
            width="44"
            height="44"
            viewBox="0 0 44 44"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <rect x="1" y="1" width="42" height="42" rx="14" fill="white" />
            <path
              d="m22 10 11 6.5v11L22 34l-11-6.5v-11L22 10Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="m11 16.5 11 6.6 11-6.6M22 23v11"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
          <div className="network-heading-copy">
            <h2 className="network-title">
              {!health
                ? "Connecting"
                : health.mode === "testnet"
                  ? "Base Sepolia"
                  : "Simulation mode"}
            </h2>
          </div>
        </div>
        <p className="network-sub">
          {!health
            ? "Awaiting environment verification."
            : health.mode === "testnet"
              ? "Test assets · chain 84532. Mainnet data is read-only."
              : "Local preview. No onchain transactions."}
        </p>
        <Link href="/mandate" className="network-action">
          View environment
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M5 12h14m-5-5 5 5-5 5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
      </section>
      {health?.mutationAuthenticationConfigured && (
        <div className="sidebar-access">
          <label className="operator-auth">
            Operator access token
            <input
              aria-label="Operator access token"
              type="password"
              autoComplete="off"
              placeholder="API access token"
              value={operatorToken}
              onChange={(event) => setOperatorToken(event.target.value)}
            />
            <small>
              Authorizes treasury actions. Not a wallet private key. Cleared
              when you reload.
            </small>
          </label>
        </div>
      )}
      <WalletMenu executionWallet={health?.treasuryAddress ?? health?.agentWallet} />
    </aside>
  );
}
