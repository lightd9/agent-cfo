export default function GeometricBackground({
  className = "",
}: {
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 1440 900"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="currentColor" strokeWidth="1">
        <circle cx="460" cy="450" r="485" />
        <circle cx="1010" cy="450" r="485" />
        <circle cx="735" cy="450" r="760" />
        <path d="M-180-190 1180 1170M330-200 1690 1160M1450-250 90 1110M930-260-430 1100M0 450h1440" />
      </g>
    </svg>
  );
}
