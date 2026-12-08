import {
  ChartLineUp,
  ClockCounterClockwise,
  HandCoins,
  HouseLine,
  Scroll,
} from "@phosphor-icons/react";

const icons = {
  overview: HouseLine,
  earnings: ChartLineUp,
  credit: HandCoins,
  activity: ClockCounterClockwise,
  mandate: Scroll,
} as const;

export function NavIcon({
  kind,
}: {
  kind: "overview" | "earnings" | "credit" | "activity" | "mandate";
}) {
  const Icon = icons[kind];

  return (
    <Icon
      className="nav-icon"
      size={20}
      weight="duotone"
      aria-hidden="true"
      focusable="false"
    />
  );
}
