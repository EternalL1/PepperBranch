/**
 * A real document's versions, as the History screen shows them: each one's
 * changes against the version before it on its own line, and for main
 * versions what differs from the current one. Worked out on the server, so
 * the page gets the changed paragraphs, not every version's whole text.
 */

import type { HistoryEntry, Person } from './demo';
import { diffDocs } from './versioning/diff';
import { diffSheets, listChanges } from './xlsx/diff';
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
  const current = newestFirst.find((r) => r.draftId === null);
  return newestFirst.map((r) => {
    const parents = r.parents.filter((p) => byId.has(p));
    // A version's changes are against the version before it on its own line: for a merge, the main version it was merged into.
    const previous = byId.get(r.parents[0])?.content ?? older.get(r.parents[0]) ?? (parents.length ? byId.get(parents[0])!.content : []);
    const main = r.draftId === null;
    return {
      id: r.id,
      label: main && r.number ? `v${r.number}` : undefined,
      by: person(r.authorId),
      message: r.note || (main ? `Version ${r.number}` : 'Saved version'),
      when: when(r.createdAt),
      main,
      parents,
      line: r.draftId ?? 'main',
      // For ordering: never before its parents, even when saved in the same instant (a merge saves the draft's last version too).
      createdAt: order.get(r.id)!,
      sheet: r.sheet,
      changes: changes(previous, r.content, r.sheet),
      compare: main && current && r.id !== current.id ? changes(r.content, current.content, r.sheet).map(([then, now]) => ({ then, now })) : undefined,
    };
  });
}

/** Each paragraph (or cell, row or column of a spreadsheet) that differs: its text before ('' if added) and after ('' if removed). */
function changes(before: Doc, after: Doc, sheet = false): [string, string][] {
  if (sheet) return listChanges(diffSheets(before, after));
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
