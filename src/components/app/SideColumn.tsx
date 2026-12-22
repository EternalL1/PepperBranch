'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * The column beside a document. It stays in view as you scroll, but a column
 * taller than the window first scrolls with the page until its last card is
 * on screen, then stays there (document.css), so every card can be reached.
 * CSS can't know its height, so this keeps --side-h up to date.
 */
export function SideColumn({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => el.style.setProperty('--side-h', `${el.offsetHeight}px`);
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return <aside ref={ref}>{children}</aside>;
}
