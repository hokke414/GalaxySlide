export function Logo({ size = 28 }: { size?: number }) {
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
        <linearGradient id="glx-logo-grad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B6DFF" />
          <stop offset="0.55" stopColor="#5B8CFF" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#0C0E18" />
      <rect x="1" y="1" width="62" height="62" rx="15" stroke="rgba(255,255,255,.1)" />
      <ellipse
        cx="32"
        cy="35"
        rx="21"
        ry="8.5"
        transform="rotate(-20 32 35)"
        stroke="url(#glx-logo-grad)"
        strokeWidth="3.2"
      />
      <ellipse
        cx="32"
        cy="32"
        rx="17"
        ry="7"
        transform="rotate(32 32 32)"
        stroke="rgba(255,255,255,.28)"
        strokeWidth="1.4"
      />
      <circle cx="32" cy="34" r="6.4" fill="url(#glx-logo-grad)" />
      <circle cx="51" cy="25" r="2.6" fill="#22D3EE" />
      <circle cx="13" cy="40" r="1.8" fill="rgba(255,255,255,.65)" />
    </svg>
  )
}
