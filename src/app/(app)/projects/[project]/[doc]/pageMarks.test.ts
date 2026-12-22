import { describe, expect, it } from 'vitest';
import { diffDocs } from '@/lib/versioning/diff';
import type { Block, Doc } from '@/lib/versioning/types';
import { pageMarks } from './pageMarks';

const p = (id: string, text: string, image?: string): Block => ({ id, type: 'paragraph', runs: [{ text }], ...(image ? { image } : {}) });

describe('pageMarks', () => {
  const before: Doc = [p('a', 'Road crashes are a growing problem.'), p('b', 'This section defines the scope.'), p('c', 'Scope'), p('d', '[Image]', '11111111')];
  const after: Doc = [p('a', 'Road crashes are a serious and growing problem.'), p('n', 'A new sentence.'), p('c', 'Scope'), p('d', '[Image]', '22222222')];
  const marks = pageMarks(diffDocs(before, after), before, after);

  it('numbers the changes in order and marks each side at its own paragraph', () => {
    expect(marks.before.map((m) => [m.index, m.kind, m.order])).toEqual([
      [0, 'changed', 0],
      [1, 'removed', 1],
      [3, 'picture', 3],
    ]);
    expect(marks.after.map((m) => [m.index, m.kind, m.order])).toEqual([
      [0, 'changed', 0],
      [1, 'added', 2],
      [3, 'picture', 3],
    ]);
  });

  it('anchors a change one side doesn’t have to the paragraph before it there', () => {
    // The removed paragraph lines up with the one above it in the draft; the added one, with the paragraph it replaced.
    expect(marks.after.find((m) => m.index === 0)?.anchorFor).toEqual([1]);
    expect(marks.before.find((m) => m.index === 1)?.anchorFor).toEqual([2]);
  });

  it('gives the removed and added words as ranges of each side’s text', () => {
    const [from, to] = marks.after[0].words![0];
    expect(after[0].runs[0].text.slice(from, to)).toBe('serious and ');
    expect(marks.before[0].words).toEqual([]);
  });
});
