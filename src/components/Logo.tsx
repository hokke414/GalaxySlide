export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden
    >
      <defs>
        <radialGradient id="glx-moon-fill" cx="36%" cy="30%" r="78%">
          <stop stopColor="#FFFCF2" />
          <stop offset="0.5" stopColor="#DFE4F1" />
          <stop offset="1" stopColor="#92A0C6" />
        </radialGradient>
        <linearGradient id="glx-orbit" x1="9" y1="40" x2="55" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="rgba(180,195,255,0.12)" />
          <stop offset="0.55" stopColor="rgba(180,195,255,0.55)" />
          <stop offset="1" stopColor="rgba(180,195,255,0.1)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#0B0D13" />
      <rect x="1" y="1" width="62" height="62" rx="15" stroke="rgba(255,255,255,.09)" />
      <ellipse
        cx="32"
        cy="34"
        rx="23"
        ry="8"
        transform="rotate(-17 32 34)"
        stroke="url(#glx-orbit)"
        strokeWidth="1.3"
      />
      <circle cx="32" cy="32" r="13.5" fill="url(#glx-moon-fill)" />
      <circle cx="27.5" cy="28" r="2.6" fill="rgba(122,133,168,.22)" />
      <circle cx="36" cy="35" r="1.9" fill="rgba(122,133,168,.18)" />
      <circle cx="51" cy="22" r="2.3" fill="#E8C98B" />
      <circle cx="14" cy="45" r="1.3" fill="rgba(255,255,255,.55)" />
    </svg>
  )
}
