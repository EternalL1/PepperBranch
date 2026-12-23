'use client';

import { useEffect, useRef, useState } from 'react';
import { Check } from './Check';

type Action = { label: string; run: () => void };
type Toast = { id: number; text: string; action?: Action; problem?: boolean };

const listeners = new Set<(t: Toast) => void>();
let lastId = 0;

/** Show a short confirmation at the bottom of the screen. Call it from anywhere in the app. */
export function toast(text: string, action?: Action) {
  show({ id: ++lastId, text, action });
}

/** The same, for something that didn't work: a red mark, and longer to read it. */
export function toastProblem(text: string) {
  show({ id: ++lastId, text, problem: true });
}

function show(t: Toast) {
  for (const listen of listeners) listen(t);
}

const SHOWN_FOR = 4000;
const PROBLEM_SHOWN_FOR = 8000;
const LEAVE = 200; // matches the leave transition in app.css

/**
 * Where toasts appear. Rendered once, in the app layout. At most three at a time;
 * each one waits while you point at it, focus it, or the tab is hidden.
 */
export function Toaster() {
  const [toasts, setToasts] = useState<(Toast & { leaving?: boolean })[]>([]);

  useEffect(() => {
    const listen = (t: Toast) => setToasts((ts) => [...ts.filter((x) => !x.leaving).slice(-2), t]);
    listeners.add(listen);
    return () => {
      listeners.delete(listen);
    };
  }, []);

  function dismiss(id: number) {
    setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), LEAVE);
  }

  return (
    <section className="toasts" aria-label="Notifications" aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} leaving={!!t.leaving} onDone={() => dismiss(t.id)} />
      ))}
    </section>
  );
}

function ToastItem({ toast: t, leaving, onDone }: { toast: Toast; leaving: boolean; onDone: () => void }) {
  const [held, setHeld] = useState(false);
  const left = useRef(t.problem ? PROBLEM_SHOWN_FOR : SHOWN_FOR);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  // Count down only while nobody is reading it; pick up where it left off.
  useEffect(() => {
    if (held || leaving) return;
    let started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      started = Date.now();
      timer = setTimeout(() => done.current(), left.current);
    };
    const pause = () => {
      clearTimeout(timer);
      left.current -= Date.now() - started;
    };
    const onVisibility = () => (document.hidden ? pause() : run());
    if (!document.hidden) run();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      pause();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [held, leaving]);

  return (
    <div
      className="toast"
      data-leaving={leaving || undefined}
      data-problem={t.problem || undefined}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {t.problem ? <Mark /> : <Check />}
      <p>{t.text}</p>
      {t.action && (
        <button
          className="btn quiet small"
          type="button"
          onClick={() => {
            t.action!.run();
            onDone();
          }}
        >
          {t.action.label}
        </button>
      )}
    </div>
  );
}

/** The "!" on a toast for something that didn't work. */
function Mark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v9M12 19v.01" />
    </svg>
  );
}
