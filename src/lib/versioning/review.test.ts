import { describe, expect, it } from 'vitest';
import { merge } from './merge';
import { comparedFiles, lastChange, parseChoices, previewMerge, settle } from './review';
import { blockText } from './types';
import { p } from './test-helpers';

const base = [p('intro', 'Many students write papers in groups.'), p('method', 'We surveyed 50 students.')];

describe('previewMerge', () => {
  it('finds no changes in an untouched draft', () => {
    const out = previewMerge(base, base, base);
    expect(out.diff.changes).toBe(0);
    expect(out.merged?.map(blockText)).toEqual(base.map(blockText));
  });

  it('keeps the main document’s newer changes alongside the draft’s', () => {
    const ours = [base[0], p('method', 'We surveyed 50 students in April.')];
    const main = [p('intro', 'Most students write papers in groups.'), base[1]];
    const out = previewMerge(base, ours, main);
    expect(out.diff.changes).toBe(1);
    expect(out.conflicts).toBe(0);
    expect(out.merged?.map(blockText)).toEqual(['Most students write papers in groups.', 'We surveyed 50 students in April.']);
  });

  it('gives no merged document while paragraphs conflict', () => {
    const ours = [base[0], p('method', 'We surveyed 60 students.')];
    const main = [base[0], p('method', 'We surveyed 120 students.')];
    const out = previewMerge(base, ours, main);
    expect(out.conflicts).toBe(1);
    expect(out.merged).toBeNull();
  });
});

describe('settling conflicts', () => {
  const ours = [base[0], p('method', 'We surveyed 60 students.')];
  const main = [p('intro', 'Most students write papers in groups.'), p('method', 'We surveyed 120 students.')];
  const keyOf = () => merge(base, ours, main).conflicts[0].key;

  it('keeps the main document’s other changes and applies the choice', () => {
    const saved = parseChoices({ method: { key: keyOf(), choice: { combined: '  We surveyed 120 students in April. ' } } });
    const out = settle(base, ours, main, saved);
    expect('doc' in out && out.doc.map(blockText)).toEqual(['Most students write papers in groups.', 'We surveyed 120 students in April.']);
  });

  it('can keep either side', () => {
    const mine = settle(base, ours, main, parseChoices({ method: { key: keyOf(), choice: { take: 'ours' } } }));
    expect('doc' in mine && mine.doc.map(blockText)[1]).toBe('We surveyed 60 students.');
    const theirs = settle(base, ours, main, parseChoices({ method: { key: keyOf(), choice: { take: 'theirs' } } }));
    expect('doc' in theirs && theirs.doc.map(blockText)[1]).toBe('We surveyed 120 students.');
  });

  it('ignores a choice made before one side changed again', () => {
    const out = settle(base, ours, main, parseChoices({ method: { key: 'stale', choice: { take: 'ours' } } }));
    expect(out).toEqual({ unresolved: ['method'] });
  });

  it('drops choices that aren’t well formed', () => {
    const parsed = parseChoices({ a: { key: 'k', choice: { take: 'both' } }, b: { key: 1, choice: { take: 'ours' } }, c: { key: 'k', choice: { combined: '   ' } }, d: 'x' });
    expect(parsed.size).toBe(0);
    expect(parseChoices(null).size).toBe(0);
    expect(parseChoices([1]).size).toBe(0);
  });
});

describe('lastChange', () => {
  const v = (by: string, ...content: (typeof base)[number][]) => ({ by, content });
  const start = v('Ben', ...base);
  const ana = v('Ana', base[0], p('method', 'We surveyed 120 students.'));

  it('names whoever changed the paragraph, not whoever merged last', () => {
    const carl = v('Carl', p('intro', 'Most students write in groups.'), ana.content[1]);
    expect(lastChange([start, ana, carl], 'method')?.by).toBe('Ana');
    expect(lastChange([start, ana, carl], 'intro')?.by).toBe('Carl');
  });

  it('counts deleting it, and finds nothing for an untouched one', () => {
    const carl = v('Carl', ana.content[0]);
    expect(lastChange([start, ana, carl], 'method')?.by).toBe('Carl');
    expect(lastChange([start, ana, carl], 'intro')).toBeUndefined();
  });
});

describe('comparedFiles', () => {
  const say = (text: string) => [{ id: 'a', type: 'paragraph' as const, runs: [{ text }] }];
  const base = { id: 'v1', content: say('Start.'), file: 'v1.docx' };
  const head = { id: 'd1', content: say('Edited.'), file: 'd1.docx' };

  it('shows the starting file on both sides until something is uploaded', () => {
    expect(comparedFiles(base, undefined, null)).toEqual({ before: 'v1', after: 'v1' });
    expect(comparedFiles(base, undefined, say('Start.'))).toEqual({ before: 'v1', after: 'v1' });
  });

  it('shows the draft’s own file once it has one', () => {
    expect(comparedFiles(base, head, null)).toEqual({ before: 'v1', after: 'd1' });
  });

  it('shows text when a file is missing or doesn’t have the draft’s edits', () => {
    expect(comparedFiles({ ...base, file: null }, undefined, null)).toBeNull();
    expect(comparedFiles(base, { ...head, file: null }, null)).toBeNull();
    expect(comparedFiles(base, undefined, say('Typed here.'))).toBeNull();
    expect(comparedFiles(base, head, say('Typed since.'))).toBeNull();
  });
});
