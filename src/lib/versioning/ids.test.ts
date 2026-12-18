import { describe, expect, it } from 'vitest';
import { normalizeIds, similarity } from './ids';
import { counter, p } from './test-helpers';

const ids = (doc: { id: string }[]) => doc.map((b) => b.id);

describe('normalizeIds', () => {
  it('leaves a document with unique ids alone', () => {
    const doc = [p('a', 'One'), p('b', 'Two')];
    expect(normalizeIds(doc, doc, counter())).toEqual(doc);
  });

  it('gives blocks without an id a new one', () => {
    expect(ids(normalizeIds([p('a', 'One'), p('', 'Two')], undefined, counter()))).toEqual(['a', 'new-1']);
  });

  it('keeps the id on the half of a split that holds more of the old paragraph', () => {
    const before = [p('a', 'We surveyed 50 students in April.')];
    // Enter pressed after "students": the editor copies the id onto both halves.
    const after = [p('a', 'We surveyed 50 students'), p('a', ' in April.')];
    expect(ids(normalizeIds(after, before, counter()))).toEqual(['a', 'new-1']);
  });

  it('keeps the id on the old text when Enter is pressed at the start of a paragraph', () => {
    const before = [p('a', 'Introduction text.')];
    const after = [p('a', ''), p('a', 'Introduction text.')];
    expect(ids(normalizeIds(after, before, counter()))).toEqual(['new-1', 'a']);
  });

  it('gives pasted copies of existing paragraphs new ids', () => {
    const before = [p('a', 'One'), p('b', 'Two')];
    const after = [p('a', 'One'), p('b', 'Two'), p('a', 'One'), p('b', 'Two')];
    expect(ids(normalizeIds(after, before, counter()))).toEqual(['a', 'b', 'new-1', 'new-2']);
  });

  it('never hands out an id already in the document', () => {
    const make = (() => { const queue = ['b', 'b', 'fresh']; return () => queue.shift()!; })();
    expect(ids(normalizeIds([p('a', 'x'), p('a', 'y'), p('b', 'z')], undefined, make))).toEqual(['a', 'fresh', 'b']);
  });

  it('returns unique ids for any mix of duplicates', () => {
    const out = normalizeIds([p('a', '1'), p('a', '2'), p('', '3'), p('a', '4'), p('c', '5')], [p('a', '4')], counter());
    expect(new Set(ids(out)).size).toBe(out.length);
    expect(out[3].id).toBe('a');
  });
});

describe('similarity', () => {
  it('scores shared starts and ends against the old text', () => {
    expect(similarity('abcdef', 'abcdef')).toBe(1);
    expect(similarity('abcdef', 'abc')).toBe(0.5);
    expect(similarity('abcdef', 'def')).toBe(0.5);
    expect(similarity('abcdef', '')).toBe(0);
    expect(similarity('', '')).toBe(1);
  });
});
