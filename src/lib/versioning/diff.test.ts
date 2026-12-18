import { describe, expect, it } from 'vitest';
import { diffDocs, diffText, lcs } from './diff';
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
