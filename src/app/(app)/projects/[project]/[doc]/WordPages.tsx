'use client';

import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { LoadingCard } from '@/components/app/BusyScreen';
import { loadFirstPage, loadWordFile } from './wordFile';
import { showBullet } from './bullets';
import { spaceLines } from './lineSpacing';
import { keepElementsInside, keepInside, outside } from './outside';
import { pageSize, pageScale } from './pageSize';
import type { Mark } from './wordMarks';
import './word.css';

/** Where a Word file is on its way to the screen, in order. */
export type State = 'getting' | 'drawing' | 'marking' | 'ready' | 'failed';
export const STAGES: State[] = ['getting', 'drawing', 'marking', 'ready'];

/** A file's links are whatever its author typed; a `javascript:` one would run as whoever clicks it. */
function dropUnsafeLinks(root: HTMLElement) {
  for (const a of root.querySelectorAll('a')) if (!['http:', 'https:', 'mailto:'].includes(a.protocol)) a.removeAttribute('href');
}

/** Each drawing's styles are for the whole page, so each has a class of its own: two papers side by side would restyle each other. */
let drawings = 0;

/**
 * A file's style names, fonts and colours can smuggle in rules for the rest of
 * the page, or load something from another site: keep only its own fonts, and
 * plain rules for its own pages. And show its bullets.
 */
function tidyStyles(root: HTMLElement, name: string) {
  const mine = new RegExp(`^\\s*[a-z]*\\.${name}(?![0-9])`);
  for (const { sheet } of root.querySelectorAll('style')) {
    for (let i = (sheet?.cssRules.length ?? 0) - 1; i >= 0; i--) {
      const rule = sheet!.cssRules[i];
      const own = rule instanceof CSSStyleRule ? rule.selectorText.split(',').every((s) => mine.test(s)) : rule instanceof CSSFontFaceRule && !outside(rule.style.getPropertyValue('src'));
      if (!own) sheet!.deleteRule(i);
      else if (rule instanceof CSSStyleRule) {
        while (rule.cssRules?.length) rule.deleteRule(0);
        keepInside(rule.style);
        showBullet(rule);
      }
    }
  }
}

/** Files already loaded this visit, by address, so each loads once. */
const files = new Map<string, Promise<Uint8Array>>();
function load(src: string, firstPage: boolean): Promise<Uint8Array> {
  const key = firstPage ? `page ${src}` : src;
  if (!files.has(key)) {
    const p = firstPage ? loadFirstPage(src) : loadWordFile(src);
    p.catch(() => files.delete(key));
    files.set(key, p);
  }
  return files.get(key)!;
}

/**
 * A version's Word file drawn as its real pages: fonts, spacing, pictures,
 * tables, headers and footers, as Word lays them out. While it loads, a card
 * says how far it's got: the plain text first, then the real pages, would
 * jump. If it can't be shown, `fallback` (the plain text) shows instead.
 */
export function WordPages({ src, label, fallback }: { src: string; label: string; fallback: ReactNode }) {
  const [state, setState] = useState<State>('getting');
  return (
    <div className="min-w-0">
      {state !== 'ready' && state !== 'failed' && (
        <OpeningDocument at={STAGES.indexOf(state)} />
      )}
      {state === 'failed' && fallback}
      <WordRender src={src} label={label} hidden={state !== 'ready'} onState={setState} />
    </div>
  );
}

/**
 * Just the drawn pages, with the changed paragraphs marked (`marks`), for one
 * side of a comparison; or only the first page, for a card. Says when it's
 * ready, or failed, through `onState`.
 */
export function WordRender({
  src,
  label,
  hidden,
  onState,
  marks,
  texts,
  side = 'after',
  firstPage = false,
}: {
  src: string;
  label: string;
  hidden: boolean;
  onState: (s: State) => void;
  marks?: Mark[];
  /** The version's paragraphs, to find the marked ones by. */
  texts?: string[];
  side?: 'before' | 'after';
  firstPage?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  // Read when the pages are drawn. Next keeps this page while you're away, so a newer version's marks can arrive later.
  const marksRef = useRef(marks);
  const textsRef = useRef(texts);
  const report = useRef(onState);
  useEffect(() => {
    report.current = onState;
    marksRef.current = marks;
    textsRef.current = texts;
  });
  const marked = useMemo(() => JSON.stringify(marks), [marks]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let stop = false;
    (async () => {
      try {
        const [{ renderAsync }, bytes] = await Promise.all([import('docx-preview'), load(src, firstPage)]);
        if (stop) return;
        report.current('drawing');
        // Drawn aside first: what's in the page starts loading at once.
        const pages = document.createElement('div');
        const name = `docx${++drawings}`;
        await renderAsync(new Blob([bytes as BlobPart]), pages, pages, {
          className: name,
          inWrapper: true,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          // A first page comes without the fonts in its file.
          ignoreFonts: firstPage,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          renderComments: false,
          renderChanges: false,
          // Web pages embedded in a file would run their scripts as whoever opens it.
          renderAltChunks: false,
          useBase64URL: true,
        });
        if (stop) return;
        keepElementsInside(pages);
        dropUnsafeLinks(pages);
        for (const page of pages.querySelectorAll<HTMLElement>('section')) pageSize(page.style);
        el.replaceChildren(...pages.childNodes);
        tidyStyles(el, name);
        await spaceLines(el);
        if (stop) return;
        if (el.querySelector('img')) {
          const { placeCrops, placePagePictures, placeWidePictures } = await import('./wordPictures');
          if (stop) return;
          try {
            placePagePictures(el, bytes);
            placeWidePictures(el, bytes);
          } catch (e) {
            // The pages are still right; only a picture may be a little off.
            console.error('The pictures couldn’t be placed:', e);
          }
          placeCrops(el);
        }
        placeAnchoredPictures(el);
        if (marksRef.current?.length) {
          report.current('marking');
          const { markPages } = await import('./wordMarks');
          try {
            markPages(el, bytes, marksRef.current, side, textsRef.current);
          } catch (e) {
            // The pages are still right; only the marks are missing.
            console.error('The changes couldn’t be marked on the pages:', e);
          }
        }
        // A card shows only the top of the first page.
        if (!firstPage) {
          const { splitPages } = await import('./wordBreaks');
          if (stop) return;
          try {
            await splitPages(el);
          } catch (e) {
            // Everything is still there; a page may only be too long.
            console.error('The pages couldn’t be split:', e);
          }
          try {
            const { numberPages } = await import('./pageNumbers');
            numberPages(el, bytes);
          } catch (e) {
            console.error('The pages couldn’t be numbered:', e);
          }
        }
        if (stop) return;
        setReady(true);
        report.current('ready');
      } catch (e) {
        console.error('The Word file couldn’t be shown:', e);
        if (!stop) report.current('failed');
      }
    })();
    return () => {
      stop = true;
    };
  }, [src, side, firstPage, marked]);

  // Fit the pages to the column: a Letter page is 816px wide, wider than a phone, and a landscape one 1056px.
  useEffect(() => {
    const el = box.current;
    if (!el || !ready) return;
    const pages = [...el.querySelectorAll<HTMLElement>('section')];
    const fit = () => {
      const room = el.clientWidth;
      if (!room) return;
      // Scaled, not zoomed: Safari draws zoomed text no smaller than 9px, so its lines would break elsewhere.
      // A scaled page still takes its full room, so its margins give back the rest.
      const sizes = pages.map((p) => [p.offsetWidth, p.offsetHeight, pageScale(p.offsetWidth, room)]);
      for (const [i, [width, height, scale]] of sizes.entries()) {
        pages[i].style.transform = scale < 1 ? `scale(${scale})` : '';
        pages[i].style.margin = `0 ${width * (scale - 1)}px ${height * (scale - 1)}px 0`;
      }
      el.style.setProperty('--word-scale', String(Math.max(...sizes.map(([, , scale]) => scale))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready, hidden]);

  return <div ref={box} className="word-pages" role="document" aria-label={label} hidden={hidden} />;
}

/**
 * The card shown where the pages will be, while they load. Fades in after a
 * moment (so a file kept in this browser never flashes it), and adds a note
 * if the first visit to a big paper takes a while.
 */
export function WordWait({ title, steps, at }: { title: string; steps: string[]; at: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="word-wait">
      <LoadingCard
        title={title}
        steps={steps}
        at={Math.min(at, steps.length - 1)}
        hint={slow ? 'A paper with many pictures takes a few seconds the first time. After that, it opens from this browser.' : undefined}
      />
    </div>
  );
}

/** The card from the click on a document until its pages are drawn: the page's placeholder, then WordPages, show the same one. */
export function OpeningDocument({ at = 0 }: { at?: number }) {
  return <WordWait title="Opening the document" steps={['Getting its newest version', 'Laying out its pages']} at={at} />;
}

/**
 * docx-preview places a floating ("anchored") picture relative to the point in
 * the line where it's anchored, so in a centred header line the logos land in
 * the middle, or off the page. Word measures them from the paragraph's edge:
 * place them from there.
 */
function placeAnchoredPictures(root: HTMLElement) {
  for (const img of root.querySelectorAll('img')) {
    const box = img.parentElement;
    if (!box || box.style.position !== 'relative' || box.style.width !== '0px') continue;
    const p = box.closest('p');
    if (!p) continue;
    box.style.position = 'absolute';
    p.style.position = 'relative';
  }
}
