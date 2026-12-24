/**
 * Marque Palabre — deux arcs épais en rotation (deux voix qui tournent)
 * autour d'une graine centrale. Lisible dès 16 px, monochrome, dessiné à la main.
 */
export function Mark({
  size = 32,
  animate = false,
  className = "",
}: {
  size?: number;
  animate?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <g stroke="currentColor" strokeWidth="6" strokeLinecap="round">
        <path
          d="M33.6 35.5 A15 15 0 0 1 9.2 21.4"
          pathLength={100}
          className={animate ? "draw-mark" : undefined}
        />
        <path
          d="M14.4 12.5 A15 15 0 0 1 38.8 26.6"
          pathLength={100}
          className={animate ? "draw-mark" : undefined}
          style={animate ? { animationDelay: "0.35s" } : undefined}
        />
      </g>
      <circle cx="24" cy="24" r="4.5" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({
  className = "",
  size = 24,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <span
      className={`font-display font-semibold leading-none tracking-[-0.015em] ${className}`}
      style={{ fontSize: size }}
    >
      Palabre
    </span>
  );
}

export function Brand({
  size = 34,
  animate = false,
  markOnly = false,
}: {
  size?: number;
  animate?: boolean;
  markOnly?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5 text-clay">
      <Mark size={size} animate={animate} />
      {!markOnly && (
        <Wordmark
          size={Math.round(size * 0.72)}
          className="text-ink"
        />
      )}
    </span>
  );
}
