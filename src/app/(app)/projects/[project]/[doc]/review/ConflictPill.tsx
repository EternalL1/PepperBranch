'use client';

import { useEffect, useState } from 'react';

/**
 * A pill at the bottom of the review that takes you to each conflict in turn.
 * With a single conflict it steps aside while that conflict is on screen.
 */
export function ConflictPill({ ids }: { ids: string[] }) {
  const [at, setAt] = useState(-1);
  const [inView, setInView] = useState<Set<string>>(new Set());

  useEffect(() => {
    const seen = new IntersectionObserver((entries) =>
      setInView((prev) => {
        const next = new Set(prev);
        for (const e of entries) {
          if (e.isIntersecting) next.add(e.target.id);
          else next.delete(e.target.id);
        }
        return next;
      }),
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) seen.observe(el);
    }
    return () => seen.disconnect();
  }, [ids]);

  if (ids.length === 0) return null;
  const hidden = ids.length === 1 && inView.has(ids[0]);

  function go() {
    const n = (at + 1) % ids.length;
    const el = document.getElementById(ids[n]);
    if (!el) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
    // Replay the flash, even on the conflict it flashed last time.
    el.removeAttribute('data-flash');
    void el.offsetWidth;
    el.setAttribute('data-flash', '');
    setAt(n);
  }

  const label = ids.length === 1 ? '1 conflict' : at < 0 ? `${ids.length} conflicts` : `Conflict ${at + 1} of ${ids.length}`;
  return (
    <div className="conflict-pill" data-hidden={hidden || undefined} inert={hidden}>
      <span className="dot" aria-hidden="true" />
      <span role="status">{label}</span>
      <button className="btn primary small" type="button" onClick={go}>
        {ids.length === 1 ? 'Show me' : at < 0 ? 'Go to the first' : 'Next'}
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 2v8M2.5 6.5 6 10l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
