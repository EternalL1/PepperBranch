import { OrchidShapes } from '@/components/Orchid';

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

/** A key for the middle of an AuthorRing, where someone chooses a new password. */
export function RingKey() {
  return (
    <g fill="none" stroke="var(--ink)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
      <circle cy="-15" r="13" />
      <path d="M0 -2V30M0 28H11M0 15H8" />
    </g>
  );
}

/** The orchid, in colour, sized to sit in the middle of an AuthorRing. */
export function RingLogo() {
  return (
    <g transform="translate(0 2) scale(0.82)">
      <OrchidShapes />
    </g>
  );
}
