'use client';

import { useEffect, useRef, useState } from 'react';

type View = 'split' | 'unified';
const KEY = 'pb-diff-view';

/**
 * Jump to the previous or next change, and switch between Split (before and
 * after side by side) and Unified (the old paragraph just above the new one).
 * The view is remembered on this device; phones always get Unified.
 */
export function DiffTools() {
  const [view, setView] = useState<View>('split');
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    // Reading the saved pick after the page loads, since the server can't know it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === 'unified' || saved === 'split') setView(saved);
  }, []);
  useEffect(() => {
    root.current?.closest('.diff')?.setAttribute('data-view', view);
  }, [view]);

  function pick(next: View) {
    setView(next);
    localStorage.setItem(KEY, next);
  }

  /** Scrolls the next change below (or above) the middle of the screen into view, and marks it. */
  function jump(step: 1 | -1) {
    const rows = [...(root.current?.closest('.diff')?.querySelectorAll<HTMLElement>('.diff-row:not([data-kind="same"])') ?? [])];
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
      <div className="diff-view" role="group" aria-label="Show changes">
        {(['split', 'unified'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => pick(v)}>
            {v === 'split' ? 'Split' : 'Unified'}
          </button>
        ))}
      </div>
    </div>
  );
}
