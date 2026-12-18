'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const LINKS = [
  { href: '#how', label: 'How it works' },
  { href: '#start', label: 'Get started' },
];

type Box = { x: number; w: number };

/**
 * The island's middle links, with one highlight pill that slides between them.
 *
 * The pill follows the pointer and keyboard focus. When neither is on a link,
 * it rests on the link for the section in the middle of the screen, or fades
 * out if that's none of them. It appears in place rather than sliding in from
 * the last link it left, and with reduced motion it only fades.
 */
export function NavLinks() {
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const [hovered, setHovered] = useState<number | null>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [slide, setSlide] = useState(false);
  const target = hovered ?? current;

  const measure = useCallback(() => {
    const el = target === null ? null : links.current[target];
    if (!el) return;
    setBox({ x: el.offsetLeft, w: el.offsetWidth });
  }, [target]);

  // Slide only between links; appear and disappear in place.
  const wasShown = useRef(false);
  useLayoutEffect(() => {
    setSlide(wasShown.current && target !== null);
    wasShown.current = target !== null;
    measure();
  }, [target, measure]);

  // Keep the pill fitted when fonts load or the window resizes.
  useEffect(() => {
    const ro = new ResizeObserver(measure);
    links.current.forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [measure]);

  // Which section sits across the middle of the screen.
  useEffect(() => {
    const sections = LINKS.map((l) => document.querySelector<HTMLElement>(l.href));
    const inView = new Set<number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const i = sections.indexOf(e.target as HTMLElement);
          if (e.isIntersecting) inView.add(i);
          else inView.delete(i);
        }
        setCurrent(inView.size ? Math.max(...inView) : null);
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    sections.forEach((s) => s && io.observe(s));
    return () => io.disconnect();
  }, []);

  return (
    <nav aria-label="Page" className="relative hidden sm:flex" onPointerLeave={() => setHovered(null)}>
      <span
        aria-hidden="true"
        className={`nav-pill absolute inset-y-0 left-0 rounded-full bg-(--hover) ${slide ? 'nav-pill-slide' : ''}`}
        style={{
          width: box?.w ?? 0,
          transform: `translateX(${box?.x ?? 0}px)`,
          opacity: target === null || !box ? 0 : 1,
        }}
      />
      {LINKS.map((link, i) => (
        <a
          key={link.href}
          ref={(el) => {
            links.current[i] = el;
          }}
          href={link.href}
          aria-current={current === i ? 'location' : undefined}
          onPointerEnter={() => setHovered(i)}
          onFocus={() => setHovered(i)}
          onBlur={() => setHovered(null)}
          className={`relative rounded-full px-3.5 py-1.5 no-underline transition-colors duration-200 ${target === i ? 'text-ink' : 'text-muted'}`}
        >
          {link.label}
        </a>
      ))}
    </nav>
  );
}
