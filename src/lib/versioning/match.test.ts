import { describe, expect, it } from 'vitest';
import { diffDocs } from './diff';
import { matchIds } from './match';
import { merge } from './merge';
import { type Block, type Doc, blockText } from './types';

const p = (id: string, text: string): Block => ({ id, type: 'paragraph', runs: [{ text }] });
const h = (id: string, text: string): Block => ({ id, type: 'heading', level: 1, runs: [{ text }] });
/** An uploaded file: same text, but every id is fresh. */
const upload = (...texts: (string | Block)[]): Doc => texts.map((t, i) => (typeof t === 'string' ? p(`new${i}`, t) : { ...t, id: `new${i}` }));
let n = 0;
const match = (before: Doc, after: Doc) => matchIds(before, after, () => `made${++n}`);
const ids = (doc: Doc) => doc.map((b) => b.id);

const v1: Doc = [
  h('h1', 'Introduction'),
  p('p1', 'Many students write papers in groups.'),
  p('p2', 'We surveyed 50 students in April.'),
  p('p3', 'Most found shared documents confusing.'),
];

describe('matchIds', () => {
  it('keeps every id when nothing changed', () => {
    expect(ids(match(v1, upload('Introduction', ...v1.slice(1).map(blockText))))).toEqual(['h1', 'p1', 'p2', 'p3']);
  });

  it('keeps the id of an edited paragraph and gives a new one to an added paragraph', () => {
    const out = match(v1, upload('Introduction', 'Many students write papers in groups.', 'We surveyed 120 students in April.', 'Some used email to send drafts.', 'Most found shared documents confusing.'));
    expect(ids(out)).toEqual(['h1', 'p1', 'p2', 'made1', 'p3'].map((id) => (id === 'made1' ? out[3].id : id)));
    expect(out[3].id).toMatch(/^made/);
  });

  it('keeps the id of a paragraph rewritten past recognition in the same spot', () => {
    const out = match(v1, upload('Introduction', 'Many students write papers in groups.', 'Our method was an online questionnaire.', 'Most found shared documents confusing.'));
    expect(ids(out)).toEqual(['h1', 'p1', 'p2', 'p3']);
    expect(diffDocs(v1, out).rows.map((r) => r.kind)).toEqual(['formatting', 'same', 'changed', 'same']);
  });

  it('shows two full rewrites of the same paragraph as a conflict, not as two paragraphs', () => {
    const rewrite = (text: string) => match(v1, upload('Introduction', 'Many students write papers in groups.', text, 'Most found shared documents confusing.'));
    expect(merge(v1, rewrite('Our method was an online questionnaire.'), rewrite('Fifty interviews, held by phone.')).conflicts.map((c) => c.id)).toEqual(['p2']);
  });

  it('shows a clash when both replace a placeholder with several paragraphs', () => {
    const replace = (...texts: string[]) => match(v1, upload('Introduction', 'Many students write papers in groups.', ...texts, 'Most found shared documents confusing.'));
    expect(merge(v1, replace('Alpha beta.', 'Gamma delta.'), replace('Epsilon zeta.', 'Eta theta.')).conflicts.map((c) => c.id)).toEqual(['p2']);
  });

  it('does not take a moved paragraph’s id for a rewrite, or swap a heading for a paragraph', () => {
    const moved = match(v1, upload('Introduction', 'Something else entirely.', 'We surveyed 50 students in April.', 'Most found shared documents confusing.', 'Many students write papers in groups.'));
    expect(moved[4].id).toBe('p1');
    expect(moved[1].id).toMatch(/^made/);
    expect(match([h('h', 'Results')], upload('Nothing alike.'))[0].id).toMatch(/^made/);
  });

  it('keeps the id of a moved paragraph', () => {
    const out = match(v1, upload('Introduction', 'Most found shared documents confusing.', 'Many students write papers in groups.', 'We surveyed 50 students in April.'));
    expect(ids(out)).toEqual(['h1', 'p3', 'p1', 'p2']);
  });

  it('gives the half of a split paragraph most like the original its id', () => {
    const out = match([p('p1', 'Many students write papers in groups and most share one online document.')], upload('Many students write papers in groups.', 'Most share one online document.'));
    expect(out[0].id).toBe('p1');
    expect(out[1].id).toMatch(/^made/);
  });

  it('keeps a heading’s id when a word is added to it, or its style changes', () => {
    const out = match(v1, upload('Introduction and aims', ...v1.slice(1).map(blockText)));
    expect(out[0].id).toBe('h1');
    expect(match(v1, upload(p('x', 'Introduction'), ...v1.slice(1).map(blockText)))[0].id).toBe('h1');
  });

  it('ignores spacing changes from another editor', () => {
    expect(match(v1, upload('Introduction ', 'Many  students write\u00a0papers in groups.', 'We surveyed 50 students in April.', 'Most found shared documents confusing.')).map((b) => b.id)).toEqual(['h1', 'p1', 'p2', 'p3']);
  });

  it('keeps repeated paragraphs apart', () => {
    const before = [p('a', 'Table 1'), p('b', 'Body'), p('c', 'Table 1')];
    expect(ids(match(before, upload('Table 1', 'Body', 'Table 1')))).toEqual(['a', 'b', 'c']);
    const out = match(before, upload('Table 1', 'Table 1'));
    expect(new Set(ids(out)).size).toBe(2);
  });

  it('keeps the uploaded text and formatting', () => {
    const out = match(v1, upload(h('x', 'Introduction'), { id: 'y', type: 'paragraph', runs: [{ text: 'Many students ' }, { text: 'write', bold: true }, { text: ' papers in groups.' }] }));
    expect(out[0]).toEqual(h('h1', 'Introduction'));
    expect(out[1].runs[1]).toEqual({ text: 'write', bold: true });
  });

  it('lets two people’s uploads merge paragraph by paragraph', () => {
    const ben = match(v1, upload('Introduction', 'Many students write papers in groups.', 'We surveyed 120 students in April.', 'Some used email to send drafts.', 'Most found shared documents confusing.'));
    const ana = match(v1, upload('Introduction', 'Many students write papers in groups.', 'We surveyed 50 students in April.', 'Most found shared documents hard to use.'));
    const result = merge(v1, ben, ana);
    expect(result.conflicts).toEqual([]);
    expect(result.slots.map((s) => (s.kind === 'block' ? blockText(s.block) : '?'))).toEqual([
      'Introduction',
      'Many students write papers in groups.',
      'We surveyed 120 students in April.',
      'Some used email to send drafts.',
      'Most found shared documents hard to use.',
    ]);
  });

  it('shows two edits of the same paragraph as a conflict', () => {
    const ben = match(v1, upload('Introduction', 'Many students write papers in groups.', 'We surveyed 120 students in April.', 'Most found shared documents confusing.'));
    const ana = match(v1, upload('Introduction', 'Many students write papers in groups.', 'We surveyed 50 students in May.', 'Most found shared documents confusing.'));
    expect(merge(v1, ben, ana).conflicts.map((c) => c.id)).toEqual(['p2']);
  });

  it('handles an empty document on either side', () => {
    expect(match([], upload('New'))[0].id).toMatch(/^made/);
    expect(match(v1, [])).toEqual([]);
  });
});
