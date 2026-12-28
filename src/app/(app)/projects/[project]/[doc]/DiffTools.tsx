'use client';

import { useRef, useState } from 'react';

/**
 * Jump to the previous or next change, and mark it for a moment so your eye
 * lands on it. With `total`, it says which one you're on: "2 of 7". A
 * spreadsheet leaves it out: its arrows go row by row, but it counts cells.
 */
export function DiffTools({ total }: { total?: number }) {
  const [place, setPlace] = useState<number>();
  const root = useRef<HTMLDivElement>(null);
  const at = useRef(-1);
  const row = useRef<HTMLElement>(null);

  /**
   * Scrolls the change after (or before) the last one shown into view, and
   * marks it. It counts changes instead of measuring the scroll position: a
   * change near the top or bottom of the page can't be brought to the middle.
   */
  function jump(step: 1 | -1) {
    const cols = root.current?.closest('.diff')?.querySelector<HTMLElement>('.word-cols:not([hidden])');
    if (cols) return jumpPages(cols, step);
    const rows = [...(root.current?.closest('.diff')?.querySelectorAll<HTMLElement>('.diff-row[data-change], tr[data-change]') ?? [])].filter((r) => r.offsetParent);
    if (!rows.length) return;
    // Not found the first time, or after switching sheets: start at the first change, or the last.
    const last = row.current ? rows.indexOf(row.current) : -1;
    const target = rows[step === 1 ? (last + 1) % rows.length : last > 0 ? last - 1 : rows.length - 1];
    row.current = target;
    setPlace(rows.indexOf(target) + 1);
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
    setPlace(next + 1);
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
      {total !== undefined && (
        <span className="meta diff-place" role="status">
          {place ? (
            <>
              <span className="sr-only">Change </span>
              {place} of {total}
            </>
          ) : (
            `${total} ${total === 1 ? 'change' : 'changes'}`
          )}
        </span>
      )}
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
