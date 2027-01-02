import { pageScale } from './pageSize';

/** The furthest in, from pages that fit their column. */
const MOST = 4;
/** What two taps zoom to: about a page's real size on a phone. */
const TAPPED = 2.25;

/** A pinch past either end gives a little, less the further it goes, then springs back. */
export function soft(zoom: number) {
  const give = (past: number, most: number) => (past * most * 0.55) / (most + past * 0.55);
  if (zoom > MOST) return MOST + give(zoom - MOST, 1.5);
  return zoom < 1 ? 1 - give(1 - zoom, 0.3) : zoom;
}
/** Just under the app's bar, in px from the top of the screen. */
const UNDER_BAR = 90;

/** A spot on the screen. */
type Point = { x: number; y: number };

/** What scrolls the pages up and down: a comparison's column, History's card, or the window. */
function scroller(el: HTMLElement): Element {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement!;
}

/** `reset` fits the pages to their column again; `stop` lets them go. */
export type PageZoom = { reset: () => void; stop: () => void };

/**
 * Fits the drawn pages in `el` to its width, and lets two fingers, or two taps, zoom
 * them from there: only the pages grow, and they scroll sideways in their own box.
 * What's between the fingers stays there. `zoom` is where it starts;
 * without `onZoom` the pages only fit.
 */
export function zoomPages(el: HTMLElement, zoom: number, onZoom?: (zoom: number) => void): PageZoom {
  const fit = () => {
    const room = el.clientWidth;
    if (!room) return;
    el.toggleAttribute('data-zoomed', zoom > 1);
    // Scaled, not zoomed: Safari draws zoomed text no smaller than 9px, so its lines would break elsewhere.
    // A scaled page still takes its full room, so its margins give back the rest.
    const pages = [...el.querySelectorAll<HTMLElement>('section')];
    const sizes = pages.map((p) => [p.offsetWidth, p.offsetHeight, pageScale(p.offsetWidth, room) * zoom]);
    for (const [i, [width, height, scale]] of sizes.entries()) {
      pages[i].style.transform = scale === 1 ? '' : `scale(${scale})`;
      pages[i].style.margin = `0 ${width * (scale - 1)}px ${height * (scale - 1)}px 0`;
    }
    el.style.setProperty('--word-scale', String(Math.max(...sizes.map(([, , scale]) => scale))));
  };

  /** Does `change`, with the spot that was at `from` on the screen now at `to`. */
  const keep = (change: () => void, from: Point, to = from) => {
    const pages = el.querySelector<HTMLElement>(':scope > [class$="-wrapper"]');
    if (!pages) return;
    const was = pages.getBoundingClientRect();
    change();
    const is = pages.getBoundingClientRect();
    el.scrollLeft += is.left + ((from.x - was.left) / was.width) * is.width - to.x;
    scroller(el).scrollTop += is.top + ((from.y - was.top) / was.height) * is.height - to.y;
  };

  const zoomTo = (next: number, from: Point, to?: Point) =>
    keep(
      () => {
        zoom = next;
        fit();
      },
      from,
      to,
    );

  let frame = 0;
  /** Zooms to `next` by itself, around `at`. A pinch takes over from wherever it is. */
  const glide = (next: number, at: Point) => {
    cancelAnimationFrame(frame);
    onZoom?.(next);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return zoomTo(next, at);
    const began = zoom;
    let first = 0;
    const step = (now: number) => {
      first ||= now;
      const t = Math.min(1, (now - first) / 300);
      zoomTo(t === 1 ? next : began * (next / began) ** (1 - (1 - t) ** 3), at);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  /** All the way back, around the middle of what's showing. */
  const reset = () => {
    const { top, bottom, left, width } = el.getBoundingClientRect();
    glide(1, { x: left + width / 2, y: (Math.max(top, 0) + Math.min(bottom, innerHeight)) / 2 });
  };

  let pinch: { apart: number; zoom: number; at: Point } | null = null;
  /** Where the last pinch was, until it has settled. */
  let pinched: Point | null = null;
  type Tap = Point & { time: number };
  let touch: Tap | null = null;
  let tapped: Tap | null = null;
  const near = (a: Point, b: Point, px: number) => Math.hypot(a.x - b.x, a.y - b.y) < px;
  const fingers = ([a, b]: TouchList) => ({
    apart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    at: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
  });
  /** Someone who has zoomed the whole screen needs the browser's own pinch to get back out. */
  const screenZoomed = () => (visualViewport?.scale ?? 1) >= 1.01;
  const start = (e: TouchEvent) => {
    const [{ clientX: x, clientY: y }] = e.touches;
    touch = e.touches.length === 1 ? { x, y, time: e.timeStamp } : null;
    pinch = e.touches.length === 2 && !screenZoomed() ? { ...fingers(e.touches), zoom } : null;
    if (!pinch) return;
    cancelAnimationFrame(frame);
    pinched = pinch.at;
    if (e.cancelable) e.preventDefault();
  };
  const move = (e: TouchEvent) => {
    const [{ clientX: x, clientY: y }] = e.touches;
    if (touch && !near(touch, { x, y }, 10)) touch = null;
    if (!pinch || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    const { apart, at } = fingers(e.touches);
    const started = pinch;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      zoomTo(soft((started.zoom * apart) / started.apart), started.at, at);
      started.at = pinched = at;
      onZoom?.(Math.min(MOST, Math.max(1, zoom)));
    });
  };
  const end = (e: TouchEvent) => {
    if (e.touches.length > 1) return;
    pinch = null;
    if (pinched) {
      // Almost back: all the way.
      if (zoom < 1.08) glide(1, pinched);
      else if (zoom > MOST) glide(MOST, pinched);
      pinched = null;
      return;
    }
    const tap = e.type === 'touchend' && touch && e.timeStamp - touch.time < 250 && !screenZoomed() ? touch : null;
    touch = null;
    if (tap && tapped && tap.time - tapped.time < 350 && near(tap, tapped, 30) && !(e.target as Element).closest('a')) {
      // Not also a click, or a word selected.
      if (e.cancelable) e.preventDefault();
      tapped = null;
      glide(zoom > 1 ? 1 : TAPPED, tap);
    } else tapped = tap;
  };

  fit();
  let room = el.clientWidth;
  // Also when the pages are drawn again: a new version, or other marks.
  const ro = new ResizeObserver(() => {
    const { top, left, width } = el.getBoundingClientRect();
    // A turned phone: what was just under the bar stays there.
    if (room && el.clientWidth !== room && top < UNDER_BAR) keep(fit, { x: left + width / 2, y: UNDER_BAR });
    else fit();
    room = el.clientWidth;
  });
  ro.observe(el);
  const off = new AbortController();
  const { signal } = off;
  if (onZoom) {
    el.addEventListener('touchstart', start, { passive: false, signal });
    el.addEventListener('touchmove', move, { passive: false, signal });
    el.addEventListener('touchend', end, { passive: false, signal });
    el.addEventListener('touchcancel', end, { signal });
  }
  return {
    reset,
    stop: () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
      off.abort();
    },
  };
}
