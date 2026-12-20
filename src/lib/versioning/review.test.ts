import { describe, expect, it } from 'vitest';
import { previewMerge } from './review';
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
