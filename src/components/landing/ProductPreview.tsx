import type { CSSProperties } from 'react';
import { Orchid } from '@/components/Orchid';
import { Reveal } from './Reveal';

const ben = { '--pc': 'var(--author-1)' } as CSSProperties;
const ana = { '--pc': 'var(--author-2)' } as CSSProperties;
const carl = { '--pc': 'var(--author-3)' } as CSSProperties;

function Avatar({ who, letter, className = '' }: { who: CSSProperties; letter: string; className?: string }) {
  return (
    <span
      style={who}
      className={`inline-flex size-7 flex-none items-center justify-center rounded-full bg-(--pc) text-xs font-semibold text-(--on-author) ${className}`}
    >
      {letter}
    </span>
  );
}

/**
 * A still of the review screen: Ben's draft against the main document, his
 * words in his colour, and a paragraph Ana changed too. Decorative, so it is
 * described once for screen readers instead of read out line by line.
 */
export function ProductPreview() {
  return (
    <div
      role="img"
      aria-label="The review screen: Ben's draft side by side with the main document, Ben’s added words highlighted in Ben’s colour, and a note that Ana changed the same paragraph."
      className="preview-drift relative mx-auto w-full max-w-4xl"
    >
      <div aria-hidden="true" className="glass overflow-hidden rounded-[28px] text-left">
        {/* Window bar */}
        <div className="flex items-center gap-3 border-b border-line px-5 py-3">
          {/* macOS window controls: close, minimise, zoom */}
          <span className="flex gap-2">
            <span className="size-3 rounded-full bg-[#ff5f57] shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.18)]" />
            <span className="size-3 rounded-full bg-[#febc2e] shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.18)]" />
            <span className="size-3 rounded-full bg-[#28c840] shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.18)]" />
          </span>
          <span className="flex-1 truncate text-center text-sm text-muted">
            Thesis Group 3 / <b className="font-medium text-ink">Survey paper</b>
          </span>
          <span className="flex -space-x-1.5">
            <Avatar who={ben} letter="B" className="size-6 ring-2 ring-(--surface-solid)" />
            <Avatar who={ana} letter="A" className="size-6 ring-2 ring-(--surface-solid)" />
            <Avatar who={carl} letter="C" className="size-6 ring-2 ring-(--surface-solid)" />
          </span>
        </div>

        {/* Column heads */}
        <div className="grid grid-cols-1 border-b border-line bg-surface-strong sm:grid-cols-2">
          <div className="hidden px-6 py-3 sm:block">
            <div className="text-sm font-semibold">Main document</div>
            <div className="text-xs text-muted">Where your draft started</div>
          </div>
          <div className="px-6 py-3 sm:border-l sm:border-line">
            <div className="text-sm font-semibold">Ben&apos;s draft</div>
            <div className="text-xs text-muted">Fix the survey details · 3:25 PM</div>
          </div>
        </div>

        <div className="font-doc text-[17px] leading-relaxed" style={ben}>
          {/* One divider for the whole document, drawn once, so it runs unbroken
              past the section headings and down to the card's edge. */}
          <div className="relative pb-7">
          <span className="absolute inset-y-0 left-1/2 hidden w-px bg-line sm:block" />
          <h3 className="px-6 pt-5 pb-1 text-lg font-semibold">Introduction</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <p className="hidden px-6 pb-5 sm:block">
              <del className="text-(--del) decoration-(--del)">Introduction goes here.</del>
            </p>
            <p className="px-6 pb-5">
              <ins className="author-ins">Many students write papers in groups. Most share one document and edit it at once.</ins>
            </p>
          </div>

          <h3 className="border-t border-line px-6 pt-5 pb-1 text-lg font-semibold">Methodology</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <p className="hidden px-6 pb-4 sm:block">We surveyed 50 students.</p>
            <p className="px-6 pb-4">
              We surveyed 50 students <ins className="author-ins">in April</ins>.
            </p>
          </div>
          {/* Inside the divider's box, so the line runs to the card's bottom edge
              and the notification lands on top of it, before and after it arrives. */}
          <ConflictNotification />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The clash note as an Apple-style notification: a frosted card with the
 * sender's picture and a small app badge, their name with the time on the
 * right, the message underneath, and one fainter card stacked behind it.
 *
 * It arrives once the card is well on screen: it drops in from just above,
 * like an iOS notification, and the card behind settles in after it.
 * Timing lives in globals.css (.notif-in); the delays are set per card here.
 */
function ConflictNotification() {
  const card = 'rounded-[22px] border border-line bg-(--surface-strong) backdrop-blur-xl';
  return (
    // Arrives once the card itself is a quarter of the way up the screen, so it's seen.
    <Reveal bare margin="0px 0px -25% 0px" className="relative mx-4 font-ui sm:mx-6">
      {/* The stack: one card behind, a little narrower and fainter: "and one more". */}
      <div className={`${card} notif-in absolute inset-x-3.5 -bottom-[9px] h-12 opacity-90 shadow-[0_6px_14px_-8px_rgb(0_0_0/0.3)]`} style={{ transitionDelay: '320ms' }} />

      <div className={`${card} notif-in relative flex items-center gap-3 px-3.5 py-3 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.25)]`} style={{ transitionDelay: '250ms' }}>
        <span className="relative flex-none">
          <Avatar who={ana} letter="A" className="size-10 text-base" />
          {/* App badge, like Messages on an iPhone notification */}
          <span className="absolute -right-1 -bottom-1 inline-flex size-[18px] items-center justify-center rounded-[6px] bg-(--surface-solid) shadow-[0_0_0_1.5px_var(--surface-strong)]">
            <Orchid size={12} />
          </span>
        </span>
        <span className="min-w-0 flex-1 leading-snug">
          <span className="flex items-baseline gap-3">
            <b className="flex-1 truncate text-[15px] font-semibold">Ana</b>
            <span className="text-[13px] text-muted">now</span>
          </span>
          <span className="block text-[15px] text-pretty text-ink">Changed this paragraph too. Keep yours, keep hers, or combine both.</span>
        </span>
      </div>
    </Reveal>
  );
}
