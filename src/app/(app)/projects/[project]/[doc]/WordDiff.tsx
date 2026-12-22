'use client';

import { type ReactNode, useState } from 'react';
import type { Mark } from './wordMarks';
import { WordRender } from './WordPages';

type Side = { src: string; label: string; marks: Mark[] };
type State = 'loading' | 'ready' | 'failed';

/**
 * A comparison as the two Word files' real pages side by side, each scrolling
 * on its own, with the changed paragraphs marked. The arrows (DiffTools) line
 * both sides up on each change. Until both files are drawn, or if either
 * can't be, `children` (the text comparison) shows instead.
 */
export function WordDiff({ before, after, children }: { before: Side; after: Side; children: ReactNode }) {
  const [left, setLeft] = useState<State>('loading');
  const [right, setRight] = useState<State>('loading');
  const ready = left === 'ready' && right === 'ready';
  const failed = left === 'failed' || right === 'failed';
  return (
    <>
      {!ready && !failed && (
        <p className="meta word-loading" role="status">
          Loading the Word files’ pages…
        </p>
      )}
      {!ready && children}
      <div className="word-cols" hidden={!ready}>
        <div className="word-col before">
          <WordRender src={before.src} label={before.label} hidden={!ready} onState={setLeft} marks={before.marks} side="before" />
        </div>
        <div className="word-col after">
          <WordRender src={after.src} label={after.label} hidden={!ready} onState={setRight} marks={after.marks} side="after" />
        </div>
      </div>
    </>
  );
}
