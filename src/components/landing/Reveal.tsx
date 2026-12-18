'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Fades and lifts its content in the first time it scrolls into view.
 *
 * The hidden starting state only applies when scripts run
 * (`@media (scripting: enabled)`), so without JavaScript nothing stays hidden.
 * With reduced motion it simply appears. Styles live in globals.css.
 *
 * `bare` only marks the moment it comes into view (data-trigger, then
 * data-shown) without fading itself, so children can run their own entrance.
 * `margin` sets how far into the screen that moment is.
 */
export function Reveal({
  children,
  delay = 0,
  className = '',
  bare = false,
  margin = '0px 0px -10% 0px',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  bare?: boolean;
  margin?: string;
}) {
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
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);

  return (
    <div
      ref={ref}
      {...(bare ? { 'data-trigger': '' } : { 'data-reveal': '' })}
      className={className}
      style={delay && !bare ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
