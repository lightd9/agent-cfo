export function NavIcon({
  kind,
}: {
  kind: "overview" | "earnings" | "credit" | "activity" | "mandate";
}) {
  const paths = {
    overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    earnings: "M3 17l6-6 4 4 8-10 M15 5h6v6",
    credit: "M12 3l8 3v6c0 5-8 9-8 9S4 17 4 12V6z",
    activity: "M3 12h4l3-7 4 14 3-7h4",
    mandate: "M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4",
  };
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
    </svg>
  );
}
