"use client";

import { useTreasury } from "./treasury-provider";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./sidebar";
import WorkspaceHeader from "./workspace-header";
import TransactionPanel from "./transaction-panel";
import { legacyWorkspaceRoute } from "./routes";
import GeometricBackground from "../ui/geometric-background";
import BrandMark from "../brand-mark";
export default function WorkspaceShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { status, statusError, setStatus } = useTreasury();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const redirect = () => {
      const route = legacyWorkspaceRoute(location.hash);
      if (pathname === "/overview" && route && route !== "/overview")
        router.replace(route);
    };
    redirect();
    window.addEventListener("hashchange", redirect);
    return () => window.removeEventListener("hashchange", redirect);
  }, [pathname, router]);
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Sidebar />
      <main className="main-content" id="main-content" tabIndex={-1}>
        <GeometricBackground className="workspace-geometry" />
        <div className="content-wrap">
          <WorkspaceHeader />
          <TransactionPanel />
          <div className="workspace-page">{children}</div>
          <footer className="footer-note">
            <span className="footer-brand"><BrandMark size={20} />Agent CFO · Earn-to-Own treasury</span>
            <span>
              Test assets are not securities · Not financial advice · No issuer
              or Base endorsement implied
            </span>
          </footer>
        </div>
      </main>
      {status && (
        <div
          className={`toast ${statusError ? "toast-error" : ""}`}
          role="status"
          aria-live="polite"
        >
          <span>{statusError ? "!" : "✓"}</span>
          {status}
          <button aria-label="Dismiss status" onClick={() => setStatus("")}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
