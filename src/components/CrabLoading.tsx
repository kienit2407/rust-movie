import "../styles/crab-loading.css";

function CrabLegs({ mirrored = false }: { mirrored?: boolean }) {
  const side = mirrored ? "right" : "left";
  return (
    <g transform={mirrored ? "translate(124 0) scale(-1 1)" : undefined}>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path className={`crab-loading__leg crab-loading__leg--front crab-loading__leg--${side}`}
          d="M48 45 38 44 30 50 25 55" stroke="#eb7859" strokeWidth="4.6" />
        <path className={`crab-loading__leg crab-loading__leg--middle crab-loading__leg--${side}`}
          d="M49 48 41 50 35 57 32 60" stroke="#f48968" strokeWidth="4.3" />
        <path className={`crab-loading__leg crab-loading__leg--rear crab-loading__leg--${side}`}
          d="M52 50 47 55 45 61" stroke="#ff9a77" strokeWidth="4.1" />
      </g>
    </g>
  );
}

function CrabClaw({ mirrored = false }: { mirrored?: boolean }) {
  return (
    <g transform={mirrored ? "translate(124 0) scale(-1 1)" : undefined}>
      <g className={`crab-loading__claw ${mirrored ? "crab-loading__claw--right" : ""}`}>
        <path d="M46 43C37 40 31 32 31 25" fill="none" stroke="#ed815f" strokeLinecap="round" strokeWidth="5.6" />
        <path d="M29 30c-7-1-10-7-7-13 2-4 6-7 12-8-3 4-5 8-4 11 3-1 6-3 8-6 1 5-1 12-5 15l-4 1Z"
          fill="#ffad8d" stroke="#b95139" strokeWidth="1.25" strokeLinejoin="round" />
        <path d="M23 21c1-4 4-7 7-8" fill="none" stroke="#ffe0c9" strokeWidth="1.6" strokeLinecap="round" opacity=".8" />
      </g>
    </g>
  );
}

/** Branded status for real media/catalog fetches, never for decorative preload. */
export default function CrabLoading({
  label, compact = false, className = "",
}: {
  label: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      data-crab-loading
      className={`crab-loading ${compact ? "crab-loading--compact" : ""} ${className}`}
    >
      <svg viewBox="0 0 124 68" aria-hidden="true" focusable="false">
        <g className="crab-loading__travel">
          <ellipse cx="62" cy="63" rx="31" ry="3.5" fill="#000" opacity=".32" />
          <CrabLegs />
          <CrabLegs mirrored />
          <g className="crab-loading__body">
            <CrabClaw />
            <CrabClaw mirrored />
            <path d="M54 39 52 24m18 15 2-15" fill="none" stroke="#e98565" strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="51.7" cy="24.2" r="4.3" fill="#ffbea0" />
            <circle cx="72.3" cy="24.2" r="4.3" fill="#ffbea0" />
            <circle cx="52.3" cy="24.1" r="1.65" fill="#311a1a" />
            <circle cx="71.7" cy="24.1" r="1.65" fill="#311a1a" />
            <path d="M38 41c2-8 12-13 24-13s22 5 24 13c2 10-9 17-24 17s-26-7-24-17Z"
              fill="#ed7858" stroke="#9f3f2d" strokeWidth="1.5" />
            <path d="M41 40c4-6 12-10 21-10s17 4 21 10c-5-3-12-5-21-5s-16 2-21 5Z" fill="#ffb797" opacity=".85" />
            <path d="M45 49c5 5 11 7 17 7s12-2 17-7" fill="none" stroke="#bd523d" strokeWidth="1.3" opacity=".6" />
            <path d="M58 38v11c0 .7.7 1.1 1.3.76l9-5.5a.9.9 0 0 0 0-1.52l-9-5.5c-.6-.34-1.3.05-1.3.76Z" fill="#fff0e2" />
          </g>
        </g>
      </svg>
      <span className={compact ? "sr-only" : "crab-loading__label"}>{label}</span>
    </div>
  );
}
