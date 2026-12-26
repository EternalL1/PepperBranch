/**
 * Lines up two versions of a spreadsheet. A file has no lasting ids, only
 * positions, and one row or column added near the top moves everything after
 * it. So sheets are matched by name, columns by their heading and what's in
 * them, and rows by what's in them, the way matchIds does paragraphs.
 */

import { diffArrays } from 'diff';
import { newId } from '../versioning/ids';
import { type Block, type Doc, blockText } from '../versioning/types';

export interface Sheet {
  head: Block;
  rows: Block[];
}

export function sheetsOf(doc: Doc): Sheet[] {
  const out: Sheet[] = [];
  for (const b of doc) {
    if (!b.cells) out.push({ head: b, rows: [] });
    else out.at(-1)?.rows.push(b);
  }
  return out;
}

/** Gives a new file's sheets and rows the ids of the ones they were in `before`. The rest get new ids. */
export function matchSheets(before: Doc, after: Doc, makeId: () => string = newId): Doc {
  const old = sheetsOf(before);
  const now = sheetsOf(after);
  const pairs = new Map<Sheet, Sheet>();
  const left = new Set(old);
  const pair = (n: Sheet, o: Sheet | undefined) => {
    if (!o) return;
    pairs.set(n, o);
    left.delete(o);
  };
  for (const n of now) pair(n, [...left].find((o) => blockText(o.head) === blockText(n.head)));
  // Renamed: a sheet left over on each side that shares at least half its rows. Not by their formulas' results: one edit can change those in every row.
  for (const n of now) {
    if (pairs.has(n)) continue;
    const shared = (o: Sheet, as: (row: Block) => string) => {
      const texts = new Set(n.rows.map(as));
      return o.rows.filter((r) => texts.has(as(r))).length;
    };
    const alike = [...left].filter((o) => (o.rows.length || n.rows.length ? shared(o, rowKey) * 2 >= Math.max(o.rows.length, n.rows.length) : left.size === 1));
    // Sheets with the same labels and different formulas or results: the one with the most rows exactly the same.
    const exactly = (r: Block) => JSON.stringify(r.cells);
    pair(n, alike.length > 1 ? alike.map((o) => ({ o, rows: shared(o, exactly) })).reduce((a, b) => (b.rows > a.rows ? b : a)).o : alike[0]);
  }
  return now.flatMap((n) => {
    const o = pairs.get(n);
    const ids = o ? matchRows(o.rows, n.rows) : [];
    return [{ ...n.head, id: o?.head.id ?? makeId() }, ...n.rows.map((r, i) => ({ ...r, id: ids[i] ?? makeId() }))];
  });
}

/** A cell as compared: a formula's result changes by itself, so any formula counts as the same. */
const key = (row: Block, column: number) => {
  const c = row.cells!.find(([n]) => n === column);
  return c ? (c[2] ? '=' : c[1]) : '';
};

/** A whole row, compared that way. */
const rowKey = (row: Block) => JSON.stringify(row.cells!.map(([n, text, formula]) => [n, formula ? '=' : text]));

/** Rows this alike are the same row, edited. */
const SIMILAR = 0.5;
/** Past this many old × new rows in one gap, it isn't searched for edits. */
const MAX_GAP = 250_000;

/** The id each new row takes from the old ones, or null if it's new. */
function matchRows(before: Block[], after: Block[]): (string | null)[] {
  const ids: (string | null)[] = after.map(() => null);
  const used = new Set<number>();
  const take = (o: number, n: number) => {
    ids[n] = before[o].id;
    used.add(o);
  };
  // Only the columns both have, so adding a column doesn't make every row look new.
  const both = alignColumns(before, after).filter((c): c is { before: number; after: number } => c.before !== undefined && c.after !== undefined);
  const values = (rows: Block[], side: 'before' | 'after') =>
    rows.map((r) => {
      const at = new Map(r.cells!.map(([n, text, formula]) => [n, formula ? '=' : text]));
      return both.map((c) => at.get(c[side]) ?? '');
    });
  const oldValues = values(before, 'before');
  const newValues = values(after, 'after');
  const oldKeys = oldValues.map((v) => JSON.stringify(v));
  const newKeys = newValues.map((v) => JSON.stringify(v));

  // 1. The same row, in the same order.
  const anchors = sameInOrder(oldKeys, newKeys);
  for (const [o, n] of anchors) take(o, n);
  // 2. Between those, a row with mostly the same cells was edited. As many old rows as new ones: edited one for one.
  const bounds: [number, number][] = [[-1, -1], ...anchors, [before.length, after.length]];
  const gaps: [number[], number[]][] = [];
  for (let g = 0; g + 1 < bounds.length; g++) {
    const os = range(bounds[g][0] + 1, bounds[g + 1][0]);
    const ns = range(bounds[g][1] + 1, bounds[g + 1][1]);
    if (!os.length || !ns.length) continue;
    gaps.push([os, ns]);
    if (os.length * ns.length > MAX_GAP) continue;
    for (const [i, j] of align(os.length, ns.length, (i, j) => {
      const s = similarity(oldValues[os[i]], newValues[ns[j]]);
      return s >= SIMILAR ? s : 0;
    })) take(os[i], ns[j]);
  }
  // 3. Moved or sorted: the same row somewhere else, then the same first cell (a name or a number) somewhere else.
  for (const name of [(v: string[]) => JSON.stringify(v), (v: string[]) => v[0]]) {
    const free = new Map<string, number[]>();
    oldValues.forEach((v, o) => {
      if (!used.has(o) && name(v)) free.set(name(v), [...(free.get(name(v)) ?? []), o]);
    });
    const wanted = new Map<string, number>();
    newValues.forEach((v, n) => ids[n] ?? wanted.set(name(v), (wanted.get(name(v)) ?? 0) + 1));
    newValues.forEach((v, n) => {
      if (ids[n]) return;
      const rows = free.get(name(v));
      // By its first cell only when no other row has the same one.
      if (rows?.length && (name(v) !== v[0] || (rows.length === 1 && wanted.get(v[0]) === 1))) take(rows.shift()!, n);
    });
  }
  // 4. Rewritten where it was.
  for (const [os, ns] of gaps) {
    const o = os.filter((i) => !used.has(i));
    const n = ns.filter((i) => !ids[i]);
    if (o.length === n.length) o.forEach((i, k) => take(i, n[k]));
  }
  return ids;
}

/** Each column of either version, in order: where it was and where it is, or only one if it was added or deleted. */
export type Column = { before?: number; after?: number };

/** How many rows of a column are looked at to recognise it. */
const SAMPLE = 200;

export function alignColumns(before: Block[], after: Block[]): Column[] {
  const width = (rows: Block[]) => rows.reduce((n, r) => Math.max(n, r.cells!.at(-1)![0] + 1), 0);
  const [a, b] = [width(before), width(after)];
  const heads = (rows: Block[], n: number) => range(0, n).map((c) => (rows[0] ? key(rows[0], c) : ''));
  const [ha, hb] = [heads(before, a), heads(after, b)];
  // Usually nothing moved.
  if (a === b && ha.every((h, i) => h === hb[i])) return range(0, a).map((c) => ({ before: c, after: c }));

  const counts = (rows: Block[], n: number) => {
    const out = range(0, n).map(() => new Map<string, number>());
    for (const r of rows.slice(0, SAMPLE)) for (const [c, text, formula] of r.cells!) out[c].set(formula ? '=' : text, (out[c].get(formula ? '=' : text) ?? 0) + 1);
    return out;
  };
  const [ca, cb] = [counts(before, a), counts(after, b)];
  const size = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0);
  const [sa, sb] = [ca.map(size), cb.map(size)];
  const pairs = align(a, b, (i, j) => {
    let shared = 0;
    for (const [text, n] of ca[i]) shared += Math.min(n, cb[j].get(text) ?? 0);
    const alike = sa[i] + sb[j] ? (2 * shared) / (sa[i] + sb[j]) : 0.5; // Two empty columns are alike enough.
    const score = ha[i] && ha[i] === hb[j] ? 0.6 + 0.4 * alike : 0.5 * alike;
    return score >= 0.2 ? score : 0;
  });

  const out: Column[] = [];
  let [i, j] = [0, 0];
  for (const [o, n] of [...pairs, [a, b]]) {
    const [os, ns] = [range(i, o), range(j, n)];
    // As many old as new between two known ones: each was rewritten in place.
    if (os.length === ns.length) os.forEach((c, k) => out.push({ before: c, after: ns[k] }));
    else out.push(...os.map((c) => ({ before: c })), ...ns.map((c) => ({ after: c })));
    if (o < a && n < b) out.push({ before: o, after: n });
    [i, j] = [o + 1, n + 1];
  }
  return out;
}

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

/** The share of cells that are the same, of those filled in either row. The same first cell, usually a name or a number, is enough. */
function similarity(a: string[], b: string[]): number {
  let same = 0;
  let filled = 0;
  a.forEach((v, i) => {
    if (!v && !b[i]) return;
    filled++;
    if (v === b[i]) same++;
  });
  if (!filled) return 0;
  return Math.max(same / filled, a[0] && a[0] === b[0] ? SIMILAR : 0);
}

/** Pairs of [old, new] positions with the same key, in order. */
function sameInOrder(a: string[], b: string[]): [number, number][] {
  const out: [number, number][] = [];
  // Rows that were sorted have little in common in order, and looking for it would take minutes.
  const parts = diffArrays(a, b, { maxEditLength: 2000 });
  let [i, j] = [0, 0];
  for (const part of parts ?? []) {
    const n = part.count ?? part.value.length;
    if (part.added) j += n;
    else if (part.removed) i += n;
    else for (let k = 0; k < n; k++) out.push([i++, j++]);
  }
  return out;
}

/** The best in-order pairing of a's items with b's, where score(i, j) > 0 means they may pair. */
function align(an: number, bn: number, score: (i: number, j: number) => number): [number, number][] {
  const scores = range(0, an).map((i) => Float64Array.from(range(0, bn), (j) => score(i, j)));
  const best = Array.from({ length: an + 1 }, () => new Float64Array(bn + 1));
  for (let i = an - 1; i >= 0; i--) {
    for (let j = bn - 1; j >= 0; j--) {
      const s = scores[i][j];
      best[i][j] = Math.max(s > 0 ? s + best[i + 1][j + 1] : 0, best[i + 1][j], best[i][j + 1]);
    }
  }
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < an && j < bn; ) {
    if (scores[i][j] > 0 && best[i][j] === scores[i][j] + best[i + 1][j + 1]) out.push([i++, j++]);
    else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  return out;
}
