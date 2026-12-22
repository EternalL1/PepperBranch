'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Mark } from './wordMarks';
import './word.css';

type State = 'loading' | 'ready' | 'failed';

/** Files already fetched this visit, by address, so each loads once. */
const files = new Map<string, Promise<Uint8Array>>();
function load(src: string): Promise<Uint8Array> {
  if (!files.has(src)) {
    const p = fetch(src).then(async (res) => {
      if (!res.ok) throw new Error(`${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    });
    p.catch(() => files.delete(src));
    files.set(src, p);
  }
  return files.get(src)!;
}

/**
 * A version's Word file drawn as its real pages: fonts, spacing, pictures,
 * tables, headers and footers, as Word lays them out. Until the file is
 * loaded, or if it can't be, `fallback` (the plain text) shows instead.
 */
export function WordPages({ src, label, fallback }: { src: string; label: string; fallback: ReactNode }) {
  const [state, setState] = useState<State>('loading');
  return (
    <div className="min-w-0">
      {state === 'loading' && (
        <p className="meta word-loading" role="status">
          Loading the Word file’s pages…
        </p>
      )}
      {state !== 'ready' && fallback}
      <WordRender src={src} label={label} hidden={state !== 'ready'} onState={setState} />
    </div>
  );
}

/**
 * Just the drawn pages, with the changed paragraphs marked (`marks`), for one
 * side of a comparison. Says when it's ready, or failed, through `onState`.
 */
export function WordRender({
  src,
  label,
  hidden,
  onState,
  marks,
  side = 'after',
}: {
  src: string;
  label: string;
  hidden: boolean;
  onState: (s: State) => void;
  marks?: Mark[];
  side?: 'before' | 'after';
}) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  // Read when the pages are drawn, not each render: the marks don't change on their own.
  const marksRef = useRef(marks);
  const report = useRef(onState);
  useEffect(() => {
    report.current = onState;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let stop = false;
    (async () => {
      try {
        const [{ renderAsync }, bytes] = await Promise.all([import('docx-preview'), load(src)]);
        if (stop) return;
        el.replaceChildren();
        await renderAsync(new Blob([bytes as BlobPart]), el, el, {
          className: 'docx',
          inWrapper: true,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          renderComments: false,
          renderChanges: false,
          useBase64URL: true,
        });
        if (stop) return;
        placeAnchoredPictures(el);
        if (marksRef.current?.length) {
          const { markPages } = await import('./wordMarks');
          try {
            markPages(el, bytes, marksRef.current, side);
          } catch (e) {
            // The pages are still right; only the marks are missing.
            console.error('The changes couldn’t be marked on the pages:', e);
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
  }, [src, side]);

  // Fit the pages to the column: a Letter page is 816px wide, wider than a phone.
  useEffect(() => {
    const el = box.current;
    if (!el || !ready) return;
    const fit = () => {
      const page = el.querySelector<HTMLElement>('section.docx');
      if (page && el.clientWidth) el.style.setProperty('--word-zoom', String(Math.min(1, el.clientWidth / page.offsetWidth)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready, hidden]);

  return <div ref={box} className="word-pages" role="document" aria-label={label} hidden={hidden} />;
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
