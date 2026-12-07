export const workspaceRoutes = [
  {
    href: "/overview",
    key: "overview",
    label: "Overview",
    title: "Treasury overview",
    description: "Cash, policy reserve and the next treasury decision.",
  },
  {
    href: "/earnings",
    key: "earnings",
    label: "Earnings",
    title: "Earnings & allocations",
    description:
      "Brief revenue, policy earmarks and pending treasury execution.",
  },
  {
    href: "/credit",
    key: "credit",
    label: "Credit & risk",
    title: "Credit & risk",
    description:
      "Review borrowing capacity, debt repayment and collateral risk.",
  },
  {
    href: "/activity",
    key: "activity",
    label: "Activity",
    title: "Activity",
    description: "Search recorded events, transactions and accounting entries.",
  },
  {
    href: "/mandate",
    key: "mandate",
    label: "Mandate",
    title: "Mandate & deployment",
    description: "Fixed policy, operator access and connected test contracts.",
  },
] as const;
export function legacyWorkspaceRoute(hash: string): string | null {
  if (hash.startsWith("#event-")) return `/activity${hash}`;
  return (
    workspaceRoutes.find((route) => `#${route.key}` === hash)?.href ?? null
  );
}
