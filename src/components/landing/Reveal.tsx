'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Fades and lifts its content in the first time it scrolls into view.
 *
 * The hidden starting state only applies when scripts run
 * (`@media (scripting: enabled)`), so without JavaScript nothing stays hidden.
 * With reduced motion it simply appears. Styles live in globals.css.
 */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          el.dataset.shown = '';
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} data-reveal="" className={className} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </div>
  );
}
