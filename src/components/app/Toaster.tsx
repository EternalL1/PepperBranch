'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check } from './Check';

type Toast = { id: number; text: string; problem?: boolean; /** What to do about it, on a line of its own. */ next?: string };

const listeners = new Set<(t: Toast) => void>();
let lastId = 0;

/**
 * Show a short confirmation at the top of the screen. Only for news with no better place, like
 * something that's gone or happened on another page: else say it next to what was used (Said.tsx).
 */
export function toast(text: string) {
  show({ id: ++lastId, text });
}

/** The same, for something that didn't work: what happened, then what to do. A red mark, and longer to read it. */
export function toastProblem(text: string, next: string) {
  show({ id: ++lastId, text, next, problem: true });
}

function show(t: Toast) {
  for (const listen of listeners) listen(t);
}

const SHOWN_FOR = 4000;
const PROBLEM_SHOWN_FOR = 8000;
const LEAVE = 200; // matches the leave transition in app.css
const GAP = 8; // between toasts, as in app.css
const SLOP = 6; // a finger moves this far before it's a swipe, not a tap
const FAR = 24; // swiped up this far, or flicked, it goes
const FLICK = 0.11; // px per ms

/**
 * Where toasts appear. Rendered once, in the app layout. At most three at a time;
 * each one waits while you point at it, focus it, or the tab is hidden. Swipe one up to send it away.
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
  const swipe = useRef<{ from: number; y: number; at: number; speed: number; on: boolean } | null>(null);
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

  // As it goes, the ones below slide up into its place.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (leaving && box.current) box.current.style.marginBottom = `${-box.current.offsetHeight - GAP}px`;
  }, [leaving]);

  // It follows your finger up, pulls back a little if you go down, and flies on from where you let go.
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const s = swipe.current;
    if (!s || leaving) return;
    if (!s.on) {
      if (Math.abs(e.clientY - s.from) < SLOP) return;
      s.on = true;
      s.from = e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.style.transition = 'none';
    }
    s.speed = (e.clientY - s.y) / Math.max(1, e.timeStamp - s.at);
    s.y = e.clientY;
    s.at = e.timeStamp;
    const by = e.clientY - s.from;
    e.currentTarget.style.transform = `translateY(${by < 0 ? by : (by * 22) / (40 + by * 0.55)}px)`;
  }
  function onPointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    const s = swipe.current;
    swipe.current = null;
    if (!s?.on) return;
    const by = s.y - s.from;
    const away = e.type === 'pointerup' && (by < -FAR || (by < 0 && s.speed < -FLICK && e.timeStamp - s.at < 100));
    e.currentTarget.style.transition = '';
    e.currentTarget.style.transform = away ? `translateY(${by - 48}px)` : '';
    if (away) onDone();
  }

  return (
    <div
      ref={box}
      className="toast"
      data-leaving={leaving || undefined}
      data-problem={t.problem || undefined}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onPointerDown={(e) => {
        if (e.isPrimary && e.button === 0) swipe.current = { from: e.clientY, y: e.clientY, at: e.timeStamp, speed: 0, on: false };
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {t.problem ? <Mark /> : <Check />}
      <div className="toast-b">
        <p>{t.text}</p>
        {t.next && <p>{t.next}</p>}
      </div>
      {t.problem && (
        <button className="toast-x" type="button" aria-label="Dismiss" onClick={onDone}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M7 7l10 10M17 7 7 17" />
          </svg>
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
