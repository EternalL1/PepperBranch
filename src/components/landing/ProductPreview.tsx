import type { CSSProperties } from 'react';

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
 * words in his colour, and a sentence Ana changed too. Decorative, so it is
 * described once for screen readers instead of read out line by line.
 */
export function ProductPreview() {
  return (
    <div
      role="img"
      aria-label="The review screen: Ben's draft side by side with the main document, his added words highlighted in his colour, and a note that Ana changed the same sentence."
      className="relative mx-auto w-full max-w-4xl"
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
          <h3 className="px-6 pt-5 pb-1 text-lg font-semibold">Introduction</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <p className="hidden px-6 pb-5 sm:block">
              <del className="text-(--del) decoration-(--del)">Introduction goes here.</del>
            </p>
            <p className="px-6 pb-5 sm:border-l sm:border-line">
              <ins className="author-ins">Many students write papers in groups. Most share one document and edit it at once.</ins>
            </p>
          </div>

          <h3 className="border-t border-line px-6 pt-5 pb-1 text-lg font-semibold">Methodology</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <p className="hidden px-6 pb-4 sm:block">We surveyed 50 students.</p>
            <p className="px-6 pb-4 sm:border-l sm:border-line">
              We surveyed 50 students <ins className="author-ins">in April</ins>.
            </p>
          </div>
          <div
            style={ana}
            className="mx-6 mb-6 flex items-center gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--pc)_35%,transparent)] bg-[color-mix(in_oklab,var(--pc)_12%,transparent)] px-4 py-3 font-ui text-sm"
          >
            <Avatar who={ana} letter="A" />
            <span className="flex-1">
              <b className="font-semibold">Ana changed this sentence too.</b>{' '}
              <span className="text-muted">Keep yours, keep hers, or combine both.</span>
            </span>
            <span className="hidden rounded-full bg-(--hover) px-3 py-1 font-medium sm:inline">Compare</span>
          </div>
        </div>
      </div>

      {/* Floating notes, desktop only */}
      <div
        aria-hidden="true"
        className="glass absolute -top-6 -right-6 hidden items-center gap-2.5 rounded-full py-2 pr-4 pl-2 text-sm lg:flex"
      >
        <Avatar who={carl} letter="C" />
        <span>
          <b className="font-semibold">Carl merged</b> <span className="text-muted">his results</span>
        </span>
      </div>
      <div
        aria-hidden="true"
        className="glass absolute -bottom-6 -left-6 hidden items-center gap-2 rounded-full px-4 py-2 text-sm lg:flex"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
        <span>
          <b className="font-semibold">14 versions</b> <span className="text-muted">saved, nothing lost</span>
        </span>
      </div>
    </div>
  );
}
