'use client';

import { type ReactNode, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';

export type Busy = { title: string; steps: string[]; at?: number; hint?: string };

/**
 * Covers the page while something takes a while (an upload, a merge): what's
 * happening, and its steps, each done, under way, or still to come. Fades in
 * after a moment, so a quick one never flashes it. Make the page behind it
 * `inert`.
 */
export function BusyScreen({ title, steps, at = 0, hint }: Busy) {
  // Only shown after you choose a file, never in the server's render, so the
  // body is there. A portal, because a blurred card would trap a fixed child.
  return createPortal(
    <div className="upload-screen">
      <LoadingCard title={title} steps={steps} at={at} hint={hint} />
    </div>,
    document.body,
  );
}

/**
 * The card itself: also a page's placeholder while it loads (opening a
 * draft, say), in the page rather than over it.
 */
export function LoadingCard({ title, steps, at = 0, hint }: { title: string; steps: string[]; at?: number; hint?: string }) {
  return (
    <div className="upload-card">
      <h2>{title}</h2>
      <ol>
        {steps.map((step, i) => (
          <li key={step} data-state={i < at ? 'done' : i === at ? 'now' : 'next'} aria-current={i === at ? 'step' : undefined}>
            <span className="mark" aria-hidden="true">
              {i < at && (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              )}
            </span>
            {step}
          </li>
        ))}
      </ol>
      {hint && <p className="meta">{hint}</p>}
      <p className="sr-only" role="status">
        {steps[at]}
      </p>
    </div>
  );
}

/**
 * A button's slow action, with its BusyScreen: `run(what, work)` shows the
 * screen while `work` runs, until the next page opens or `work` returns. Put
 * `screen` in the page and `inert={busy}` on it. `at` is the step under way,
 * for work that has more than one.
 */
export function useBusy(at = 0): { busy: boolean; run: (what: Busy, work: () => Promise<void>) => void; screen: ReactNode } {
  const [pending, start] = useTransition();
  const [what, setWhat] = useState<Busy | null>(null);
  function run(next: Busy, work: () => Promise<void>) {
    setWhat(next);
    start(async () => {
      await work();
      setWhat(null);
    });
  }
  return { busy: pending, run, screen: pending && what ? <BusyScreen at={at} {...what} /> : null };
}

/** A file size for people: 840 KB, 3.3 MB. */
export function size(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
