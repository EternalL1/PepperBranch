'use client';

import { useRef } from 'react';

/** Jump to the previous or next change, and mark it for a moment so your eye lands on it. */
export function DiffTools() {
  const root = useRef<HTMLDivElement>(null);

  /** Scrolls the next change below (or above) the middle of the screen into view, and marks it. */
  function jump(step: 1 | -1) {
    const rows = [...(root.current?.closest('.diff')?.querySelectorAll<HTMLElement>('.diff-row[data-kind]:not([data-kind="same"])') ?? [])];
    if (!rows.length) return;
    const middle = window.innerHeight / 2;
    const tops = rows.map((r) => r.getBoundingClientRect().top + r.offsetHeight / 2 - middle);
    const target = step === 1 ? (rows.find((_, i) => tops[i] > 4) ?? rows[0]) : ([...rows].reverse().find((_, i) => tops[rows.length - 1 - i] < -4) ?? rows.at(-1)!);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    target.removeAttribute('data-flash');
    // Restart the mark even when it's the same paragraph again.
    void target.offsetWidth;
    target.setAttribute('data-flash', '');
  }

  return (
    <div className="diff-tools" ref={root}>
      <div className="diff-nav" role="group" aria-label="Go to a change">
        <button type="button" aria-label="Previous change" onClick={() => jump(-1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 15 6-6 6 6" />
          </svg>
        </button>
        <button type="button" aria-label="Next change" onClick={() => jump(1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>
    </div>
  );
}
