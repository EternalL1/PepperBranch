import { useEffect, useState } from 'react';
import { useInTutorial } from '@/components/app/Tutorial';

/** Kept for good: once someone has seen the hint, or pinched, it's done. */
const MET = 'vdocs-pinch-met';
/** In ms: when it has shown one whole spread, and when it has shown all three. */
const TAUGHT = 2000;
const DONE = 7200;

function hasMet() {
  try {
    return !!localStorage.getItem(MET);
  } catch {
    return true; // Storage can be blocked; then it would come back every time.
  }
}

export function metPinch() {
  try {
    localStorage.setItem(MET, '1');
  } catch {}
}

/** The hand's line with its fingers together, parting and apart: the same points each time, so it bends from one to the next. */
const HAND = [
  'M57.8 88.4C57.4 87.2 57 84.1 55.4 81.4C53.8 78.7 50.3 75.6 48.4 72.4C46.5 69.2 45.3 65.8 44 62.4C42.7 59 41.6 54.8 40.4 52C39.2 49.2 37.1 47.2 37 45.6C36.9 44 38.2 42.9 39.6 42.6C41 42.3 43.6 42.6 45.2 44C46.8 45.4 47.9 49 49 51.2C50.1 53.4 50.6 55.9 51.6 57.4C52.6 58.9 54 60.3 55 60C56 59.7 58.1 57.8 57.8 55.6C57.5 53.4 55.4 48.7 53.4 46.6C51.4 44.5 48.4 44.5 46 43.2C43.6 41.9 39.7 39.9 39 38.6C38.3 37.3 38.9 35.3 42 35.4C45.1 35.5 54.1 37.7 57.4 39.2C60.7 40.7 60.1 42.2 61.8 44.4C63.5 46.6 66.8 51.1 67.8 52.4M61 43C61.7 42.8 63.8 41.6 65.2 42C66.6 42.4 67.7 43.9 69.2 45.6C70.7 47.3 73.4 51.3 74.2 52.4M69.6 45.8C70.2 45.7 71.9 44.8 73 45.2C74.1 45.6 74.9 46.9 76 48.4C77.1 49.9 79 53.2 79.6 54.2M76.4 49C77 49 79 48 80.2 49.2C81.4 50.4 83 54.1 83.6 56C84.2 57.9 84.1 57 83.6 60.8C83.1 64.6 80.7 74.3 80.4 78.8C80.1 83.3 81.6 86.3 81.8 87.8',
  'M56.6 88.4C56.3 87.3 56.5 85 54.6 82C52.7 79 47.9 74.4 45.2 70.6C42.5 66.8 40.5 62.4 38.2 59C35.9 55.6 32.2 52.1 31.6 50C31 47.9 32.9 46.5 34.6 46.4C36.3 46.3 39.7 47.6 41.8 49.4C43.9 51.2 45.6 55.2 47.4 57C49.2 58.8 51.1 60.7 52.4 60.2C53.7 59.7 55 55.9 55.2 54C55.4 52.1 54.3 50.5 53.8 48.7C53.3 46.9 53.2 45.3 52.4 43.4C51.6 41.5 50.1 39.2 49 37.1C47.9 35 45.6 32.5 45.6 30.8C45.6 29.1 47.7 27 48.8 26.8C49.9 26.6 51 27.9 52.4 29.6C53.8 31.3 55.8 35 57.2 37.2C58.6 39.4 59.6 40.4 60.8 42.8C62 45.2 64 50 64.6 51.4M60.4 42.2C61 42.1 62.6 40.9 63.8 41.4C65 41.9 66.4 43.7 67.6 45.4C68.8 47.1 70.6 50.7 71.2 51.8M68 45C68.5 44.9 69.8 44 70.8 44.4C71.8 44.8 72.7 45.8 73.8 47.4C74.9 49 76.6 52.7 77.2 53.8M74.4 48.4C75 48.5 76.7 47.8 78 49C79.3 50.2 81.2 53.5 82 55.4C82.8 57.3 83.1 56.5 82.6 60.4C82.1 64.3 79.5 74.2 79.2 78.8C78.9 83.4 80.5 86.3 80.8 87.8',
  'M57 88.4C56.6 87.3 56.3 84.5 54.4 82C52.5 79.5 48.5 76.3 45.6 73.4C42.7 70.5 40.3 67.1 37.2 64.4C34.1 61.7 28.1 59.1 26.8 57.2C25.5 55.3 27.9 53.7 29.6 53.2C31.3 52.7 34.5 53.2 37.2 54.4C39.9 55.6 43.2 59.1 45.6 60.2C48 61.3 50 62.8 51.6 61.2C53.2 59.6 54.6 53.2 55 50.4C55.4 47.6 54.5 46.4 54.2 44.4C53.9 42.4 53.7 40.4 53.4 38.4C53.1 36.4 52.8 34.3 52.5 32.2C52.2 30.1 51.2 27.8 51.6 26C52 24.2 53.8 21.9 54.8 21.6C55.8 21.3 56.8 22.1 57.8 24.4C58.8 26.7 60 32.3 60.8 35.4C61.6 38.5 62 40.3 62.6 42.8C63.2 45.3 64.1 49.1 64.4 50.4M62.8 42.2C63.3 42.1 64.9 40.9 66 41.4C67.1 41.9 68.6 43.7 69.6 45.4C70.6 47.1 71.4 50.7 71.8 51.8M70.2 45.4C70.6 45.4 71.9 45 72.8 45.4C73.7 45.8 74.7 46.5 75.6 48C76.5 49.5 77.8 53.3 78.2 54.4M76.6 49.4C77.1 49.5 78.6 48.7 79.6 49.8C80.6 50.9 82 54 82.6 55.8C83.2 57.6 83.7 56.6 83.2 60.4C82.7 64.2 79.9 74.2 79.6 78.8C79.3 83.4 80.9 86.3 81.2 87.8',
];
/** The fingertips in each: across and down. */
const INDEX = { cx: [40, 48, 54.6], cy: [38.5, 30.4, 24.6] };
const THUMB = { cx: [40, 34.4, 29], cy: [42, 48.2, 55.6] };

/** One thing about the hand that changes: together, a moment, apart, held, and back, three times. */
function Move({ of, by }: { of: string; by: (string | number)[] }) {
  return (
    <animate
      attributeName={of}
      values={[0, 0, 1, 2, 2, 1, 0].map((i) => by[i]).join(';')}
      keyTimes="0;0.1;0.3;0.5;0.76;0.88;1"
      calcMode="spline"
      keySplines="0 0 1 1;0.5 0 0.8 0.7;0.2 0.4 0.4 1;0 0 1 1;0.5 0 0.8 0.7;0.2 0.4 0.4 1"
      begin="0.8s"
      dur="2s"
      repeatCount="3"
    />
  );
}

/**
 * Two fingers spreading, over the pages, the first time someone opens a paper
 * on a phone; the tutorial goes first. Rendered only once the pages are drawn,
 * so never on the server.
 */
export function PinchHint() {
  const [due, setDue] = useState(() => !hasMet() && matchMedia('(pointer: coarse) and (max-width: 720px)').matches);
  const inTutorial = useInTutorial();
  return due && !inTutorial ? <Hint onGone={() => setDue(false)} /> : null;
}

/** Touches go through it, and any touch sends it away: to read, or to pinch. Otherwise it leaves after three spreads. */
function Hint({ onGone }: { onGone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const came = performance.now();
    const leave = () => {
      // Sent away before it had shown anything: it may try again on the next paper.
      if (performance.now() - came > TAUGHT) metPinch();
      setLeaving(true);
    };
    const t = setTimeout(leave, DONE);
    window.addEventListener('pointerdown', leave, { once: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('pointerdown', leave);
    };
  }, []);
  // A still hand, already spread, for people who've asked for less motion.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pose = still ? 2 : 0;
  const tip = ({ cx, cy }: typeof INDEX) => (
    <circle cx={cx[pose]} cy={cy[pose]} r="8.9">
      {!still && <Move of="cx" by={cx} />}
      {!still && <Move of="cy" by={cy} />}
    </circle>
  );
  return (
    <div className="pinch-hint" aria-hidden data-leaving={leaving || undefined} onTransitionEnd={() => leaving && onGone()}>
      <svg viewBox="8 4 80 86" width="130" height="140">
        <g className="pinch-tips">
          {tip(INDEX)}
          {tip(THUMB)}
        </g>
        <path className="pinch-arrows" d="M60 22 70.6 11.4M62 11.2h8.8v8.8M24.4 57.8 13.8 68.4M13.6 59.8v8.8h8.8" opacity={pose / 2}>
          {!still && <Move of="opacity" by={[0, 0.5, 1]} />}
        </path>
        <path d={HAND[pose]}>{!still && <Move of="d" by={HAND} />}</path>
      </svg>
      <p>Spread two fingers to zoom in</p>
    </div>
  );
}
