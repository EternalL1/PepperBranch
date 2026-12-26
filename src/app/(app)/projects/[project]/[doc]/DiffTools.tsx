'use client';

import { useRef } from 'react';

/** Jump to the previous or next change, and mark it for a moment so your eye lands on it. */
export function DiffTools() {
  const root = useRef<HTMLDivElement>(null);
  const at = useRef(-1);

  /** Scrolls the next change below (or above) the middle of the screen into view, and marks it. */
  function jump(step: 1 | -1) {
    const cols = root.current?.closest('.diff')?.querySelector<HTMLElement>('.word-cols:not([hidden])');
    if (cols) return jumpPages(cols, step);
    const rows = [...(root.current?.closest('.diff')?.querySelectorAll<HTMLElement>('.diff-row[data-kind]:not([data-kind="same"]), tr[data-change]') ?? [])].filter((r) => r.offsetParent);
    if (!rows.length) return;
    const middle = window.innerHeight / 2;
    const tops = rows.map((r) => r.getBoundingClientRect().top + r.offsetHeight / 2 - middle);
    const target = step === 1 ? (rows.find((_, i) => tops[i] > 4) ?? rows[0]) : ([...rows].reverse().find((_, i) => tops[rows.length - 1 - i] < -4) ?? rows.at(-1)!);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    flash(target);
  }

  /**
   * On real pages each side scrolls on its own, so the changes are taken in
   * order, and each side is scrolled to put the change (or, for a paragraph
   * only one side has, the one before it) at the same height.
   */
  function jumpPages(cols: HTMLElement, step: 1 | -1) {
    const orders = [...new Set([...cols.querySelectorAll<HTMLElement>('[data-order]')].map((e) => Number(e.dataset.order)))].sort((a, b) => a - b);
    if (!orders.length) return;
    const next = step === 1 ? (orders.find((o) => o > at.current) ?? orders[0]) : ([...orders].reverse().find((o) => o < at.current) ?? orders.at(-1)!);
    at.current = next;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    cols.scrollIntoView({ block: 'nearest', behavior });
    for (const col of cols.querySelectorAll<HTMLElement>('.word-col')) {
      const el = col.querySelector<HTMLElement>(`[data-order="${next}"]`) ?? col.querySelector<HTMLElement>(`[data-anchor~="${next}"]`);
      if (!el) continue;
      const top = el.getBoundingClientRect().top - col.getBoundingClientRect().top + col.scrollTop - col.clientHeight * 0.3;
      col.scrollTo({ top, behavior });
      if (el.dataset.order === String(next)) flash(el);
    }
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

/** Marks an element for a moment, restarting the mark even when it's the same one again. */
function flash(el: HTMLElement) {
  el.removeAttribute('data-flash');
  void el.offsetWidth;
  el.setAttribute('data-flash', '');
}
