"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { legacyWorkspaceRoute } from "../workspace/routes";

/** Preserve old treasury section URLs while / serves the public landing page. */
export default function LegacySectionRedirect() {
  const router = useRouter();
  useEffect(() => {
    const redirect = () => {
      const route = legacyWorkspaceRoute(window.location.hash);
      if (route) router.replace(route);
    };
    redirect();
    window.addEventListener("hashchange", redirect);
    return () => window.removeEventListener("hashchange", redirect);
  }, [router]);
  return null;
}
