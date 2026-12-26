'use client';

import { type ReactNode, useState } from 'react';
import type { Mark } from './wordMarks';
import { STAGES, type State, WordRender, WordWait } from './WordPages';

type Side = { src: string; label: string; marks: Mark[]; texts: string[] };

/**
 * A comparison as the two Word files' real pages side by side, each scrolling
 * on its own, with the changed paragraphs marked. The arrows (DiffTools) line
 * both sides up on each change. While they load, a card says how far they've
 * got; if either can't be shown, `children` (the text comparison) shows instead.
 */
export function WordDiff({ before, after, children }: { before: Side; after: Side; children: ReactNode }) {
  const [left, setLeft] = useState<State>('getting');
  const [right, setRight] = useState<State>('getting');
  const ready = left === 'ready' && right === 'ready';
  const failed = left === 'failed' || right === 'failed';
  // Both sides go through the same steps; the card follows the one further behind.
  const at = Math.min(STAGES.indexOf(left), STAGES.indexOf(right));
  return (
    <>
      {!ready && !failed && (
        <WordWait title="Comparing the versions" steps={['Getting both Word files', 'Laying out their pages', 'Marking what changed']} at={at} />
      )}
      {failed && children}
      <div className="word-cols" hidden={!ready}>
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
