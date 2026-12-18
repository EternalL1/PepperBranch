/**
 * Rings of dots running through the six author colours: the app's mark for
 * "everyone writes in their own colour". Shared with the signed-out screen's design.
 */
const RINGS = [
  { r: 88, size: 5.2, opacity: 1 },
  { r: 70, size: 3.9, opacity: 0.78 },
  { r: 54, size: 2.8, opacity: 0.56 },
];
const DOTS = 30;

export function AuthorRing({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  const dots = RINGS.flatMap((ring, k) =>
    Array.from({ length: DOTS }, (_, i) => {
      const t = (i + (k % 2) / 2) / DOTS;
      const a = t * 2 * Math.PI - Math.PI / 2;
      const pos = t * 6;
      const from = (Math.floor(pos) % 6) + 1;
      const to = ((Math.floor(pos) + 1) % 6) + 1;
      const mix = Math.round((1 - (pos % 1)) * 100);
      return (
        <circle
          key={`${k}-${i}`}
          className="ring-dot"
          cx={(ring.r * Math.cos(a)).toFixed(1)}
          cy={(ring.r * Math.sin(a)).toFixed(1)}
          r={ring.size}
          style={{
            fill: `color-mix(in oklch, var(--author-${from}) ${mix}%, var(--author-${to}))`,
            opacity: ring.opacity,
            animationDelay: `${Math.round(t * 500 + k * 80)}ms`,
          }}
        />
      );
    }),
  );
  return (
    <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true" overflow="visible">
      {dots}
      {children}
    </svg>
  );
}

/** The PepperBranch mark, sized to sit in the middle of an AuthorRing. */
export function RingLogo() {
  return (
    <g transform="translate(-24 -24) scale(2)" fill="none" strokeWidth="2.5">
      <path d="M7 4v16" stroke="var(--ink)" />
      <path d="M7 18c0-5 10-3 10-9" stroke="var(--accent)" />
      <circle cx="7" cy="19" r="2.5" fill="var(--bg)" stroke="var(--ink)" />
      <circle cx="7" cy="5" r="2.5" fill="var(--bg)" stroke="var(--ink)" />
      <circle cx="17" cy="8" r="2.5" fill="var(--bg)" stroke="var(--accent)" />
    </g>
  );
}

/** The PepperBranch mark: a main line with a draft branching off it. */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth={2.5}>
      <path d="M7 4v16" stroke="var(--ink)" />
      <path d="M7 18c0-5 10-3 10-9" stroke="var(--accent)" />
      <circle cx="7" cy="19" r="2.5" fill="var(--surface-solid)" stroke="var(--ink)" />
      <circle cx="7" cy="5" r="2.5" fill="var(--surface-solid)" stroke="var(--ink)" />
      <circle cx="17" cy="8" r="2.5" fill="var(--surface-solid)" stroke="var(--accent)" />
    </svg>
  );
}
