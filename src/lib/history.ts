/**
 * A real document's versions, as the History screen shows them: each one's
 * changes against the version before it on its own line. Worked out on the
 * server, so the page gets the changed paragraphs, not every version's whole
 * text. Opening a version loads both whole texts (`compareVersions`).
 */

import type { HistoryEntry, Person } from './demo';
import { type DocDiff, diffDocs } from './versioning/diff';
import { type SheetsDiff, diffSheets, listChanges } from './xlsx/diff';
import { type Doc, blockText } from './versioning/types';

export type VersionRow = {
  id: string;
  parents: string[];
  draftId: string | null;
  number: number | null;
  authorId: string | null;
  note: string;
  createdAt: string;
  content: Doc;
  /** It's a spreadsheet: its changes are listed by cell. */
  sheet?: boolean;
};

/**
 * Newest first. Parents outside the list (older ones, or ones you can't see)
 * are dropped, so the graph still holds together. `older` has the text of
 * those, where known, so the oldest versions here still show what they changed.
 */
export function buildHistory(rows: VersionRow[], person: (authorId: string | null) => Person, when: (iso: string) => string, older = new Map<string, Doc>()): HistoryEntry[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const order = orderTimes(rows, byId);
  const newestFirst = [...rows].sort((a, b) => order.get(b.id)!.localeCompare(order.get(a.id)!));
  return newestFirst.map((r) => {
    const parents = r.parents.filter((p) => byId.has(p));
    // A version's changes are against the version before it on its own line: for a merge, the main version it was merged into.
    const previous = byId.get(r.parents[0])?.content ?? older.get(r.parents[0]) ?? (parents.length ? byId.get(parents[0])!.content : []);
    const main = r.draftId === null;
    const diff = r.sheet ? diffSheets(previous, r.content) : undefined;
    return {
      id: r.id,
      label: main && r.number ? `v${r.number}` : undefined,
      by: person(r.authorId),
      message: r.note || (main ? `Version ${r.number}` : 'Saved version'),
      when: when(r.createdAt),
      main,
      parents,
      first: !r.parents.length,
      line: r.draftId ?? 'main',
      // For ordering: never before its parents, even when saved in the same instant (a merge saves the draft's last version too).
      createdAt: order.get(r.id)!,
      cells: diff?.changes,
      changes: diff ? listChanges(diff) : changes(previous, r.content),
    };
  });
}

/** What an opened version is compared with: the version before it, or the current main version. */
export type Against = 'before' | 'current';

/** One side of an opened version: its text, the version whose Word file draws it (null: no file), and its number (null: saved in a draft). */
export type ComparedSide = { doc: Doc; file: string | null; number: number | null };

/** An opened version. The first one (`first`) has nothing before it. */
export type Comparison =
  | { kind: 'first'; after: ComparedSide; sheet: boolean }
  | { kind: 'doc'; before: ComparedSide; after: ComparedSide; diff: DocDiff }
  | { kind: 'sheet'; before: Pick<ComparedSide, 'number'>; after: Pick<ComparedSide, 'number'>; diff: SheetsDiff };

export function compareVersions(before: ComparedSide | undefined, after: ComparedSide, sheet: boolean): Comparison {
  if (!before) return { kind: 'first', after, sheet };
  return sheet ? { kind: 'sheet', before: { number: before.number }, after: { number: after.number }, diff: diffSheets(before.doc, after.doc) } : { kind: 'doc', before, after, diff: diffDocs(before.doc, after.doc) };
}

/** Each paragraph that differs: its text before ('' if added) and after ('' if removed). */
function changes(before: Doc, after: Doc): [string, string][] {
  return diffDocs(before, after).rows.flatMap((row): [string, string][] => {
    if (row.kind === 'added') return [['', blockText(row.after)]];
    if (row.kind === 'removed') return [[blockText(row.before), '']];
    if (row.kind === 'changed' || row.kind === 'formatting') return [[blockText(row.before), blockText(row.after)]];
    return [];
  });
}

/**
 * Each version's time, nudged a millisecond past its parents' where needed,
 * so sorting by time always puts a version after the ones it came from.
 */
function orderTimes(rows: VersionRow[], byId: Map<string, VersionRow>): Map<string, string> {
  const out = new Map<string, string>();
  const visit = (r: VersionRow, path: Set<string>): number => {
    const done = out.get(r.id);
    if (done) return Date.parse(done);
    let t = Date.parse(r.createdAt);
    path.add(r.id);
    for (const id of r.parents) {
      const parent = byId.get(id);
      if (parent && !path.has(id)) t = Math.max(t, visit(parent, path) + 1);
    }
    path.delete(r.id);
    out.set(r.id, new Date(t).toISOString());
    return t;
  };
  for (const r of rows) visit(r, new Set());
  return out;
}
