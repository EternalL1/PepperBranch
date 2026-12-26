import { describe, expect, it } from 'vitest';
import { type Choice, type SavedChoice, carryOverChoices, merge, resolve } from './merge';
import { blockText, type Doc } from './types';
import { p } from './test-helpers';

const text = (doc: Doc) => doc.map((b) => `${b.id}:${blockText(b)}`);

function clean(base: Doc, ours: Doc, theirs: Doc): string[] {
  const result = merge(base, ours, theirs);
  expect(result.conflicts).toEqual([]);
  const out = resolve(result, new Map());
  if (!out.doc) throw new Error('unexpected conflicts');
  return text(out.doc);
}

const base = [p('intro', 'Many students write papers in groups.'), p('method', 'We surveyed 50 students.'), p('results', 'Results go here.')];

describe('merge without conflicts', () => {
  it('takes changes each side made to different paragraphs', () => {
    const ours = [base[0], p('method', 'We surveyed 50 students in April.'), base[2]];
    const theirs = [p('intro', 'Most students write papers in groups.'), base[1], base[2]];
    expect(clean(base, ours, theirs)).toEqual([
      'intro:Most students write papers in groups.',
      'method:We surveyed 50 students in April.',
      'results:Results go here.',
    ]);
  });

  it('accepts the same change made on both sides', () => {
    const changed = [base[0], p('method', 'We surveyed 120 students.'), base[2]];
    expect(clean(base, changed, changed)).toEqual(text(changed));
  });

  it('keeps paragraphs added on either side, where each side put them', () => {
    const ours = [base[0], p('o1', 'Added after intro in the draft.'), base[1], base[2]];
    const theirs = [...base, p('t1', 'Added at the end of main.')];
    expect(clean(base, ours, theirs).map((s) => s.split(':')[0])).toEqual(['intro', 'o1', 'method', 'results', 't1']);
  });

  it('keeps several draft paragraphs added in a row in order', () => {
    const ours = [p('o0', 'New first'), p('o00', 'New second'), ...base];
    expect(clean(base, ours, base).map((s) => s.split(':')[0])).toEqual(['o0', 'o00', 'intro', 'method', 'results']);
  });

  it('drops a paragraph one side deleted and the other left alone', () => {
    const ours = [base[0], base[2]];
    expect(clean(base, ours, base).map((s) => s.split(':')[0])).toEqual(['intro', 'results']);
    expect(clean(base, base, ours).map((s) => s.split(':')[0])).toEqual(['intro', 'results']);
  });

  it('applies a move made in the draft', () => {
    const ours = [base[2], base[0], base[1]];
    expect(clean(base, ours, base).map((s) => s.split(':')[0])).toEqual(['results', 'intro', 'method']);
  });

  it('keeps the main document order when both sides moved the same paragraph', () => {
    const ours = [base[2], base[0], base[1]];
    const theirs = [base[0], base[2], base[1]];
    expect(clean(base, ours, theirs).map((s) => s.split(':')[0])).toEqual(['intro', 'results', 'method']);
  });

  it('merges a draft with no changes into a main document that moved on', () => {
    const theirs = [base[0], p('method', 'We surveyed 120 students.'), base[2]];
    expect(clean(base, base, theirs)).toEqual(text(theirs));
  });
});

describe('merge with conflicts', () => {
  const ours = [base[0], p('method', 'We surveyed 50 students in April.'), base[2]];
  const theirs = [base[0], p('method', 'We surveyed 120 students.'), base[2]];

  it('flags a paragraph both sides changed differently', () => {
    const result = merge(base, ours, theirs);
    expect(result.conflicts.map((c) => [c.id, c.kind])).toEqual([['method', 'both-changed']]);
    expect(resolve(result, new Map())).toEqual({ doc: null, unresolved: ['method'] });
  });

  it('settles a conflict with keep mine, keep theirs, or combine both', () => {
    const result = merge(base, ours, theirs);
    const pick = (choice: Choice) => text(resolve(result, new Map([['method', choice]])).doc!)[1];
    expect(pick({ take: 'ours' })).toBe('method:We surveyed 50 students in April.');
    expect(pick({ take: 'theirs' })).toBe('method:We surveyed 120 students.');
    expect(pick({ combined: 'We surveyed 120 students in April.' })).toBe('method:We surveyed 120 students in April.');
  });

  it('flags a change on one side and a deletion on the other', () => {
    const deleted = [base[0], base[2]];
    expect(merge(base, ours, deleted).conflicts.map((c) => c.kind)).toEqual(['changed-deleted']);
    expect(merge(base, deleted, theirs).conflicts.map((c) => c.kind)).toEqual(['deleted-changed']);
  });

  it('lets "keep theirs" on a deleted paragraph remove it', () => {
    const result = merge(base, ours, [base[0], base[2]]);
    const out = resolve(result, new Map([['method', { take: 'theirs' }]]));
    expect(text(out.doc!).map((s) => s.split(':')[0])).toEqual(['intro', 'results']);
  });

  it('treats a formatting change against a word change as a conflict', () => {
    const bold = [base[0], p('method', '**We** surveyed 50 students.'), base[2]];
    expect(merge(base, bold, theirs).conflicts).toHaveLength(1);
  });
});

describe('merging again after someone else merged first', () => {
  const ours = [p('intro', 'Groups write papers.'), p('method', 'We surveyed 50 students in April.'), base[2]];
  const theirs1 = [p('intro', 'Students write papers.'), p('method', 'We surveyed 120 students.'), base[2]];

  function saved(result: ReturnType<typeof merge>, choices: Record<string, Choice>): Map<string, SavedChoice> {
    return new Map(result.conflicts.map((c) => [c.id, { key: c.key, choice: choices[c.id] }]));
  }

  it('keeps earlier choices for paragraphs that have not changed since', () => {
    const first = merge(base, ours, theirs1);
    const choices = saved(first, { intro: { take: 'ours' }, method: { take: 'theirs' } });
    // Someone merged a change to "results" only: both earlier conflicts are untouched.
    const theirs2 = [...theirs1.slice(0, 2), p('results', 'Most groups had lost work before.')];
    const again = merge(base, ours, theirs2);
    const carried = carryOverChoices(again, choices);
    expect([...carried.keys()]).toEqual(['intro', 'method']);
    expect(resolve(again, carried).doc).not.toBeNull();
  });

  it('asks again about a paragraph that changed since the earlier choice', () => {
    const first = merge(base, ours, theirs1);
    const choices = saved(first, { intro: { take: 'ours' }, method: { take: 'theirs' } });
    const theirs2 = [theirs1[0], p('method', 'We surveyed 150 students.'), base[2]];
    const again = merge(base, ours, theirs2);
    expect([...carryOverChoices(again, choices).keys()]).toEqual(['intro']);
  });
});

describe('a paragraph the main document deleted and the draft kept', () => {
  const paper = ['a', 'b', 'c', 'd', 'e'].map((id) => p(id, `Paragraph ${id}.`));
  const mine = (doc: Doc) => {
    const result = merge(paper, doc, main);
    return resolve(result, new Map(result.conflicts.map((c) => [c.id, { take: c.ours ? 'ours' : 'theirs' } as Choice]))).doc!.map((b) => b.id);
  };
  // The main document edits c and deletes d.
  const main = [paper[0], paper[1], p('c', 'Paragraph c, edited.'), paper[4]];
  const d = p('d', 'Paragraph d, edited.');

  it('goes back below the paragraph the draft deleted above it', () => {
    expect(mine([paper[0], paper[1], d, paper[4]])).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(mine([d, paper[4]])).toEqual(['c', 'd', 'e']);
  });

  it('stays below what the draft added above it', () => {
    expect(mine([paper[0], paper[1], p('n', 'New.'), d, paper[4]])).toEqual(['a', 'b', 'n', 'c', 'd', 'e']);
  });
});

describe('footnote changes', () => {
  const noted = (b: (typeof base)[number], notes: string) => ({ ...b, notes });
  const main = [base[0], p('method', 'We surveyed 120 students.'), base[2]];

  it('merge beside the other side’s words, without a conflict', () => {
    const out = resolve(merge(base, [base[0], noted(base[1], 'aaaaaaaa'), base[2]], main), new Map()).doc!;
    expect(out[1]).toEqual(noted(main[1], 'aaaaaaaa'));
  });

  it('are asked about when the other side deleted the paragraph', () => {
    expect(merge(base, [base[0], noted(base[1], 'aaaaaaaa'), base[2]], [base[0], base[2]]).conflicts.map((c) => c.kind)).toEqual(['changed-deleted']);
  });
});
