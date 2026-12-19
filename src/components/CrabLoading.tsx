import "../styles/crab-loading.css";

function CrabLegs({ mirrored = false }: { mirrored?: boolean }) {
  const side = mirrored ? "right" : "left";
  return (
    <g transform={mirrored ? "translate(124 0) scale(-1 1)" : undefined}>
      <g fill="none" stroke="#dc7657" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
        <path className={`crab-loading__leg crab-loading__leg--front crab-loading__leg--${side}`} d="M43 43 34 44l-8 9" />
        <path className={`crab-loading__leg crab-loading__leg--middle crab-loading__leg--${side}`} d="M46 47 40 51l-6 8" />
        <path className={`crab-loading__leg crab-loading__leg--rear crab-loading__leg--${side}`} d="M50 49 46 54l-3 7" />
      </g>
    </g>
  );
}

function CrabClaw({ mirrored = false }: { mirrored?: boolean }) {
  return (
    <g transform={mirrored ? "translate(124 0) scale(-1 1)" : undefined}>
      <g className={`crab-loading__claw ${mirrored ? "crab-loading__claw--right" : ""}`}>
        <path d="M43 41 34 37l-4-9" fill="none" stroke="#dc7657" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="34" cy="37" r="1.1" fill="#6c342b" />
        <path d="M30 30c-6 0-10-4-10-9 0-4 3-8 7-10l1 9 7-5c2 2 3 5 2 8-1 4-4 7-7 7Z" fill="#ff9b73" />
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
          <CrabLegs />
          <CrabLegs mirrored />
          <g className="crab-loading__body">
            <CrabClaw />
            <CrabClaw mirrored />
            <path d="M52 34v-6m20 6v-6" fill="none" stroke="#ffad88" strokeWidth="3.4" strokeLinecap="round" />
            <path fillRule="evenodd"
              d="M38 43c0-8 8-13 24-13s24 5 24 13c0 8-9 13-24 13s-24-5-24-13Zm20-6v12c0 .7.8 1.2 1.4.8l10-6a.9.9 0 0 0 0-1.6l-10-6c-.6-.4-1.4.1-1.4.8Z"
              fill="#f38461" />
            <path d="M44 41c2-4 6-6 10-6m16 0c4 0 8 2 10 6" fill="none" stroke="#ffb592" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        </g>
      </svg>
      <span className={compact ? "sr-only" : "crab-loading__label"}>{label}</span>
    </div>
  );
}
