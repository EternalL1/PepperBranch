import { describe, expect, it } from 'vitest';
import { type VersionRow, buildHistory, compareVersions } from './history';
import { p } from './versioning/test-helpers';

const ana = { name: 'Ana', slot: 1 as const };
const v = (id: string, parents: string[], draftId: string | null, number: number | null, minute: number, content: VersionRow['content'], note = ''): VersionRow => ({
  id,
  parents,
  draftId,
  number,
  authorId: 'ana',
  note,
  createdAt: `2026-12-20T10:${String(minute).padStart(2, '0')}:00Z`,
  content,
});

const one = [p('a', 'Many students.'), p('b', 'We surveyed 50.')];
const drafted = [p('a', 'Many students.'), p('b', 'We surveyed 50 in April.')];
const rows = [
  v('v1', [], null, 1, 0, one, 'First version'),
  v('d1', ['v1'], 'draft', null, 5, drafted, 'Add the month'),
  v('v2', ['v1', 'd1'], null, 2, 9, drafted, 'Add the month'),
];
const history = buildHistory(rows, () => ana, (iso) => iso);

describe('buildHistory', () => {
  it('lists versions newest first, with main labels and draft lines', () => {
    expect(history.map((e) => [e.id, e.label, e.line, e.main])).toEqual([
      ['v2', 'v2', 'main', true],
      ['d1', undefined, 'draft', false],
      ['v1', 'v1', 'main', true],
    ]);
  });

  it('shows a merge’s changes against the main version it was merged into', () => {
    expect(history[0].changes).toEqual([['We surveyed 50.', 'We surveyed 50 in April.']]);
  });

  it('shows the first version as all new paragraphs', () => {
    expect(history[2].changes).toEqual([['', 'Many students.'], ['', 'We surveyed 50.']]);
  });

  it('drops parents it can’t see', () => {
    const [d] = buildHistory([v('d2', ['hidden'], 'x', null, 1, one)], () => ana, (iso) => iso);
    expect(d.parents).toEqual([]);
  });

  it('shows what the oldest version on the page changed, against one that isn’t on it', () => {
    const [d] = buildHistory([rows[1]], () => ana, (iso) => iso, new Map([['v1', one]]));
    expect(d.parents).toEqual([]);
    expect(d.first).toBe(false);
    expect(d.changes).toEqual([['We surveyed 50.', 'We surveyed 50 in April.']]);
  });

  it('puts a merge after the draft version it merged, even when saved in the same instant', () => {
    const same = [v('v1', [], null, 1, 0, one), v('d1', ['v1'], 'draft', null, 5, drafted), v('v2', ['v1', 'd1'], null, 2, 5, drafted)];
    expect(buildHistory(same, () => ana, (iso) => iso).map((e) => e.id)).toEqual(['v2', 'd1', 'v1']);
  });
});

describe('compareVersions', () => {
  const before = { doc: one, file: 'v1', number: 1 };
  const after = { doc: drafted, file: null, number: null };

  it('has both texts and what changed between them', () => {
    const c = compareVersions(before, after, false);
    expect(c).toMatchObject({ kind: 'doc', before, after, diff: { changes: 1 } });
  });

  it('shows the first version on its own', () => {
    expect(compareVersions(undefined, before, false)).toEqual({ kind: 'first', after: before, sheet: false });
  });

  it('compares a spreadsheet by cell', () => {
    expect(compareVersions({ ...before, doc: [] }, { ...after, doc: [] }, true)).toMatchObject({ kind: 'sheet', before: { number: 1 }, after: { number: null }, diff: { changes: 0 } });
  });
});
