import { useId } from "react";

/** Small mascot-derived mark, drawn as SVG so it stays crisp at navigation sizes. */
export default function BrandMark({
  size = 30,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}-orb`} cx="35%" cy="22%" r="78%">
          <stop offset="0" stopColor="#8177FF" />
          <stop offset="0.36" stopColor="#4D43E5" />
          <stop offset="0.76" stopColor="#3024C9" />
          <stop offset="1" stopColor="#1B1683" />
        </radialGradient>
        <linearGradient id={`${id}-cap`} x1="17" y1="9" x2="48" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D54D3D" />
          <stop offset="0.48" stopColor="#B52F20" />
          <stop offset="1" stopColor="#812318" />
        </linearGradient>
        <linearGradient id={`${id}-scarf`} x1="12" y1="38" x2="51" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D64B3A" />
          <stop offset="0.55" stopColor="#B52F20" />
          <stop offset="1" stopColor="#82251D" />
        </linearGradient>
        <radialGradient id={`${id}-shine`} cx="0" cy="0" r="1" gradientTransform="matrix(10 0 0 15 23 19)" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff" stopOpacity=".34" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-shadow`} x="4" y="5" width="56" height="62" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>
      <ellipse cx="33" cy="59" rx="20" ry="2.6" fill="#11152C" opacity=".16" filter={`url(#${id}-shadow)`} />
      <circle cx="32" cy="39" r="23" fill={`url(#${id}-orb)`} />
      <circle cx="32" cy="39" r="23" fill={`url(#${id}-shine)`} />
      <path d="M25 35.5c0 1.65-.82 2.5-1.85 2.5s-1.85-.85-1.85-2.5.82-2.5 1.85-2.5 1.85.85 1.85 2.5Zm17.7 0c0 1.65-.82 2.5-1.85 2.5S39 37.15 39 35.5s.82-2.5 1.85-2.5 1.85.85 1.85 2.5Z" fill="#F4F5FF" />
      <path d="M9 39.1c12 4.7 34 4.7 46 0v6.6c-12.8 5.1-33.2 5.1-46 0v-6.6Z" fill={`url(#${id}-scarf)`} />
      <path d="M35.5 44.5c3.5 1.1 7.1 1.3 10.5.6v10.2c-2.6 1.6-6.1 1.4-8.6-.5l-1.9-1.4V44.5Z" fill={`url(#${id}-scarf)`} />
      <path d="M13 40.5v3.4m5-1.8v3.3m5-2.6v3.2m5-2.9v3.2m5-3.1v3.2m5-3v3m5-3.1v3m5-4v3" stroke="#F6B4A4" strokeOpacity=".35" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M10 25c2-9.1 10.3-14.2 22-14.2S52 15.9 54 25H10Z" fill={`url(#${id}-cap)`} />
      <path d="M8.5 24.1c12 2 35 2 47 0v4.3c-12.1 2-35 2-47 0v-4.3Z" fill="#A5291D" />
      <path d="M17 18.4v4m5-6.4v5.9m5-7.8v7.8m5-8.3v8.3m5-8.1v8m5-7.1v6.7m5-4.9v4.5" stroke="#F28B76" strokeOpacity=".28" strokeWidth="1" strokeLinecap="round" />
      <circle cx="32" cy="8.6" r="4.5" fill="#DDECEF" />
      <circle cx="30.6" cy="7.1" r="1.4" fill="white" fillOpacity=".72" />
      <path d="M15 31c2-1.2 4-2 6.2-2.4" stroke="white" strokeOpacity=".12" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
