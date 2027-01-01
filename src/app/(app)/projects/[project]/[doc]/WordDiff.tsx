'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { lineUp } from './DiffTools';
import type { Mark } from './wordMarks';
import { STAGES, type State, WordRender, WordWait } from './WordPages';

/** The steps on the card while two versions load; History shows it from the moment you open one. */
export const COMPARING = ['Getting both versions', 'Laying out their pages', 'Marking what changed'];

type Side = { src: string; label: string; marks: Mark[]; texts: string[] };

/**
 * A comparison as the two Word files' real pages side by side, each scrolling
 * on its own, with the changed paragraphs marked. The arrows (DiffTools) line
 * both sides up on each change. While they load, a card says how far they've
 * got; if either can't be shown, `children` (the text comparison) shows instead.
 * With `atChange`, it opens at the first change instead of the first page.
 */
export function WordDiff({ before, after, atChange = false, children }: { before: Side; after: Side; atChange?: boolean; children: ReactNode }) {
  const [left, setLeft] = useState<State>('getting');
  const [right, setRight] = useState<State>('getting');
  const ready = left === 'ready' && right === 'ready';
  const failed = left === 'failed' || right === 'failed';
  const cols = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ready || !atChange) return;
    // The pages are fitted to their column just after they show.
    const frame = requestAnimationFrame(() => cols.current && lineUp(cols.current, 0, 'auto'));
    return () => cancelAnimationFrame(frame);
  }, [ready, atChange]);
  // Both sides go through the same steps; the card follows the one further behind.
  const at = Math.min(STAGES.indexOf(left), STAGES.indexOf(right));
  return (
    <>
      {!ready && !failed && (
        <WordWait title="Comparing the versions" steps={COMPARING} at={at} />
      )}
      {failed && children}
      <div ref={cols} className="word-cols" hidden={!ready}>
        <div className="word-col before">
          <WordRender src={before.src} label={before.label} hidden={!ready} onState={setLeft} marks={before.marks} texts={before.texts} side="before" />
        </div>
        <div className="word-col after">
          <WordRender src={after.src} label={after.label} hidden={!ready} onState={setRight} marks={after.marks} texts={after.texts} side="after" />
        </div>
      </div>
    </>
  );
}
