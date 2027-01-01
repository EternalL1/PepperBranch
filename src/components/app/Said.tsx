'use client';

import { useEffect, useState } from 'react';
import { Check } from './Check';

/** "✓ Saved", next to what you just used. Always on the page, so screen readers hear it when the words arrive. */
export function Said({ children }: { children?: string | null }) {
  return (
    <span role="status">
      {children && <SaidMark key={children}>{children}</SaidMark>}
    </span>
  );
}

/** How it looks. On its own where a screen reader is told some other way. */
export function SaidMark({ children }: { children: string }) {
  return (
    <span className="said">
      <Check />
      {children}
    </span>
  );
}

/** What to say after something you did, if anything. Gone when you leave the page. */
export function useSaid<T = string>() {
  const [said, say] = useState<T | null>(null);
  // The page is hidden, not gone, when you go to another one.
  useEffect(() => () => say(null), []);
  return [said, say] as const;
}

/** True for a moment, for a button that says "Copied". */
export function useBriefly() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), 2000);
    return () => clearTimeout(t);
  }, [on]);
  return [on, () => setOn(true)] as const;
}
