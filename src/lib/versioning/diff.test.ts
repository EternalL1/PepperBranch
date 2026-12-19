import { describe, expect, it } from 'vitest';
import { diffDocs, diffText, lcs, wordDiff } from './diff';
import { h, p } from './test-helpers';

const kinds = (before: Parameters<typeof diffDocs>[0], after: Parameters<typeof diffDocs>[1]) =>
  diffDocs(before, after).rows.map((r) => `${r.kind}:${r.id}${'moved' in r && r.moved ? ':moved' : ''}`);

describe('diffDocs', () => {
  it('matches paragraphs by id, so one edit changes one row', () => {
    const before = [p('a', 'Many students write papers in groups.'), p('b', 'We surveyed 50 students.')];
    const after = [p('a', 'Many students write papers in groups.'), p('b', 'We surveyed 120 students.')];
    expect(kinds(before, after)).toEqual(['same:a', 'changed:b']);
    expect(diffDocs(before, after).changes).toBe(1);
  });

  it('marks the changed words', () => {
    const [row] = diffDocs([p('a', 'We surveyed 50 students.')], [p('a', 'We surveyed 120 students.')]).rows;
    if (row.kind !== 'changed') throw new Error('expected a change');
    expect(row.parts.filter((x) => x.op !== 'same')).toEqual([{ op: 'del', text: '50' }, { op: 'ins', text: '120' }]);
  });

  it('shows added and removed paragraphs, a removed one where it used to be', () => {
    const before = [p('a', 'One'), p('b', 'Two'), p('c', 'Three')];
    const after = [p('a', 'One'), p('c', 'Three'), p('d', 'Four')];
    expect(kinds(before, after)).toEqual(['same:a', 'removed:b', 'same:c', 'added:d']);
  });

  it('puts a removed first paragraph at the top', () => {
    expect(kinds([p('a', 'One'), p('b', 'Two')], [p('b', 'Two')])).toEqual(['removed:a', 'same:b']);
  });

  it('detects a moved paragraph without calling its neighbours changed', () => {
    const before = [p('a', 'One'), p('b', 'Two'), p('c', 'Three')];
    const after = [p('c', 'Three'), p('a', 'One'), p('b', 'Two')];
    expect(kinds(before, after)).toEqual(['same:c:moved', 'same:a', 'same:b']);
    expect(diffDocs(before, after).changes).toBe(1);
  });

  it('detects formatting-only changes', () => {
    expect(kinds([p('a', 'Results go here.')], [p('a', '**Results** go here.')])).toEqual(['formatting:a']);
    expect(kinds([p('a', 'Results')], [h('a', 'Results')])).toEqual(['formatting:a']);
  });

  it('notes a formatting change alongside a word change', () => {
    const [row] = diffDocs([p('a', 'Results go here.')], [p('a', '**Results** are in.')]).rows;
    expect(row.kind === 'changed' && row.formatChanged).toBe(true);
  });

  it('treats identical documents as no changes', () => {
    const doc = [h('t', 'Intro'), p('a', 'Text')];
    expect(diffDocs(doc, doc).changes).toBe(0);
  });
});

describe('diffText', () => {
  it('keeps every character, in order', () => {
    const parts = diffText('the quick brown fox', 'the slow brown dog');
    expect(parts.filter((x) => x.op !== 'ins').map((x) => x.text).join('')).toBe('the quick brown fox');
    expect(parts.filter((x) => x.op !== 'del').map((x) => x.text).join('')).toBe('the slow brown dog');
  });
});

describe('lcs', () => {
  it('finds the longest run of ids in the same order', () => {
    expect(lcs(['a', 'b', 'c', 'd'], ['b', 'a', 'c', 'd'])).toHaveLength(3);
    expect(lcs([], ['a'])).toEqual([]);
  });
});

describe('wordDiff', () => {
  it('marks only the words that changed', () => {
    expect(wordDiff('We surveyed 50 students.', 'We surveyed 50 students in April.')).toEqual([
      { op: 'same', text: 'We surveyed 50 students' },
      { op: 'ins', text: ' in April' },
      { op: 'same', text: '.' },
    ]);
    expect(wordDiff('We surveyed 50 students.', 'We surveyed 120 students.')).toEqual([
      { op: 'same', text: 'We surveyed ' },
      { op: 'del', text: '50' },
      { op: 'ins', text: '120' },
      { op: 'same', text: ' students.' },
    ]);
  });

  it('reads a rewritten sentence as one removal and one insertion', () => {
    expect(wordDiff('Introduction goes here.', 'Many students write papers in groups.')).toEqual([
      { op: 'del', text: 'Introduction goes here' },
      { op: 'ins', text: 'Many students write papers in groups' },
      { op: 'same', text: '.' },
    ]);
  });

  it('keeps a long rewrite whole, even when punctuation lines up', () => {
    const a = 'Introduction goes here.';
    const b = 'Many students write papers in groups. Most share one online document and edit it at the same time.';
    const parts = wordDiff(a, b);
    expect(parts.filter((p) => p.op !== 'del').map((p) => p.text).join('')).toBe(b);
    expect(parts.filter((p) => p.op !== 'ins').map((p) => p.text).join('')).toBe(a);
    expect(parts.filter((p) => p.op === 'ins')).toHaveLength(1);
  });

  it('puts the two sides back together', () => {
    const a = 'One two three, four.';
    const b = 'One 2 three; four and five.';
    const parts = wordDiff(a, b);
    expect(parts.filter((p) => p.op !== 'ins').map((p) => p.text).join('')).toBe(a);
    expect(parts.filter((p) => p.op !== 'del').map((p) => p.text).join('')).toBe(b);
  });
});
