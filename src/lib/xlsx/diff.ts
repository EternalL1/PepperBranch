/**
 * What changed between two versions of a spreadsheet, cell by cell. Rows are
 * matched by id (match.ts), so a new row never makes the rows below it look
 * changed, and formulas are compared by the cells they point at.
 */

import { type Block, type Cell, type Doc, blockText } from '../versioning/types';
import { columnName, moveRefs, tidyFormula } from './formula';
import { type Column, type Sheet, alignColumns, sheetsOf } from './match';

export type CellDiff = {
  /**
   * `result`: the same formula gives something else now, because a cell it
   * uses changed. Nobody edited it, so it's shown but not counted.
   */
  kind: 'same' | 'changed' | 'result';
  before?: Cell;
  after?: Cell;
};

export type RowDiff = {
  id: string;
  kind: 'same' | 'changed' | 'added' | 'removed';
  moved: boolean;
  /** Its number in each version. */
  before?: number;
  after?: number;
  /** One for each of the sheet's columns. */
  cells: CellDiff[];
};

export type SheetDiff = {
  id: string;
  name: string;
  /** Its earlier name, if it was renamed. */
  was?: string;
  kind: 'same' | 'added' | 'removed';
  columns: Column[];
  rows: RowDiff[];
  changes: number;
};

export type Counts = { cells: number; rowsAdded: number; rowsRemoved: number; rowsMoved: number; columnsAdded: number; columnsRemoved: number; sheets: number };
export type SheetsDiff = { sheets: SheetDiff[]; counts: Counts; changes: number };

export function diffSheets(before: Doc, after: Doc): SheetsDiff {
  const old = new Map(sheetsOf(before).map((s) => [s.head.id, s]));
  const now = sheetsOf(after);
  const counts: Counts = { cells: 0, rowsAdded: 0, rowsRemoved: 0, rowsMoved: 0, columnsAdded: 0, columnsRemoved: 0, sheets: 0 };

  const pairs = now.map((sheet) => {
    const from = old.get(sheet.head.id);
    return { sheet, from, columns: alignColumns(from?.rows ?? [], sheet.rows) };
  });
  // Where each cell of the old version is now, by the name its sheet had.
  const moves = new Map(pairs.flatMap((p) => (p.from ? [[blockText(p.from.head).toLowerCase(), { ...movesOf(p.from, p.sheet, p.columns), name: blockText(p.sheet.head) }] as const] : [])));

  const sheets = pairs.map(({ sheet, from, columns }): SheetDiff => {
    const name = blockText(sheet.head);
    if (!from) {
      counts.sheets++;
      return { id: sheet.head.id, name, kind: 'added', columns, rows: sheet.rows.map((r) => oneSided(r, 'added', columns)), changes: 1 };
    }
    const was = blockText(from.head);
    const wasAt = new Map(from.rows.map((r, i) => [r.id, i]));
    const stayed = inOrder(sheet.rows.flatMap((r) => wasAt.get(r.id) ?? []));
    const own = was.toLowerCase();
    /** An old formula as it would read now, had nobody edited it. */
    const today = (formula: string) =>
      tidyFormula(
        moveRefs(formula, {
          column: (n, s) => moves.get(s?.toLowerCase() ?? own)?.column(n) ?? n,
          row: (n, s) => moves.get(s?.toLowerCase() ?? own)?.row(n) ?? n,
        }),
      );
    const compare = (a: Cell | undefined, b: Cell | undefined): CellDiff => {
      const same = a?.[1] === b?.[1];
      if (!a?.[2] && !b?.[2]) return { kind: same ? 'same' : 'changed', before: a, after: b };
      if (a?.[2] && b?.[2] && today(a[2]) === renamed(tidyFormula(b[2]), moves)) return { kind: same || a[1].startsWith('=') || b[1].startsWith('=') ? 'same' : 'result', before: a, after: b };
      return { kind: 'changed', before: a, after: b };
    };

    const count = { ...counts };
    const rows: RowDiff[] = [];
    // A deleted row shows where it was: after the row that was above it.
    const kept = new Set(sheet.rows.map((r) => r.id));
    const deleted = new Map<string | null, Block[]>();
    let above: string | null = null;
    for (const r of from.rows) {
      if (kept.has(r.id)) above = r.id;
      else deleted.set(above, [...(deleted.get(above) ?? []), r]);
    }
    const pushDeleted = (id: string | null) => {
      for (const r of deleted.get(id) ?? []) {
        rows.push(oneSided(r, 'removed', columns));
        counts.rowsRemoved++;
      }
    };
    pushDeleted(null);
    for (const r of sheet.rows) {
      const at = wasAt.get(r.id);
      if (at === undefined) {
        rows.push(oneSided(r, 'added', columns));
        counts.rowsAdded++;
        continue;
      }
      const o = from.rows[at];
      const a = new Map(o.cells!.map((c) => [c[0], c]));
      const b = new Map(r.cells!.map((c) => [c[0], c]));
      const cells = columns.map((c) => {
        const [x, y] = [c.before === undefined ? undefined : a.get(c.before), c.after === undefined ? undefined : b.get(c.after)];
        // A column that was added or deleted counts once, not once for each row.
        if (c.before === undefined || c.after === undefined) return { kind: 'same' as const, before: x, after: y };
        return compare(x, y);
      });
      const changed = cells.filter((c) => c.kind === 'changed').length;
      const moved = !stayed.has(at);
      counts.cells += changed;
      if (moved) counts.rowsMoved++;
      rows.push({ id: r.id, kind: changed ? 'changed' : 'same', moved, before: o.row, after: r.row, cells });
      pushDeleted(r.id);
    }
    counts.columnsAdded += columns.filter((c) => c.before === undefined).length;
    counts.columnsRemoved += columns.filter((c) => c.after === undefined).length;
    if (was !== name) counts.sheets++;
    return { id: sheet.head.id, name, was: was === name ? undefined : was, kind: 'same', columns, rows, changes: total(counts) - total(count) };
  });

  const still = new Set(now.map((s) => s.head.id));
  for (const s of old.values()) {
    if (still.has(s.head.id)) continue;
    counts.sheets++;
    const columns = alignColumns(s.rows, []);
    sheets.push({ id: s.head.id, name: blockText(s.head), kind: 'removed', columns, rows: s.rows.map((r) => oneSided(r, 'removed', columns)), changes: 1 });
  }
  return { sheets, counts, changes: total(counts) };
}

const total = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);

function oneSided(row: Block, kind: 'added' | 'removed', columns: Column[]): RowDiff {
  const side = kind === 'added' ? 'after' : 'before';
  const at = new Map(row.cells!.map((c) => [c[0], c]));
  return { id: row.id, kind, moved: false, [side]: row.row, cells: columns.map((c) => ({ kind: 'same', [side]: c[side] === undefined ? undefined : at.get(c[side]) })) };
}

type Moves = { column: (n: number) => number; row: (n: number) => number; name: string };

function movesOf(from: Sheet, to: Sheet, columns: Column[]): Omit<Moves, 'name'> {
  const now = new Map(to.rows.map((r) => [r.id, r.row!]));
  const rows = from.rows.flatMap((r) => (now.has(r.id) ? [[r.row!, now.get(r.id)!] as const] : []));
  const exact = new Map(rows);
  const exactColumn = new Map(columns.flatMap((c) => (c.before !== undefined && c.after !== undefined ? [[c.before, c.after] as const] : [])));
  /** An empty or deleted row or column moved as far as the one before it. */
  const near = (n: number, known: Map<number, number>) => {
    const to = known.get(n);
    if (to !== undefined) return to;
    for (let k = n - 1; k >= 0 && n - k < 1000; k--) if (known.has(k)) return n + known.get(k)! - k;
    return n;
  };
  return { column: (n) => near(n, exactColumn), row: (n) => near(n, exact) };
}

/** A formula with renamed sheets under the names they had, so renaming a sheet doesn't change the formulas that use it. */
function renamed(formula: string, moves: Map<string, Moves>): string {
  let out = formula;
  for (const [was, { name }] of moves) {
    if (was === name.toLowerCase()) continue;
    const written = (s: string) => (/^[\p{L}_][\p{L}\p{N}_.]*$/u.test(s) ? s.toUpperCase() : `'${s.replace(/'/g, "''")}'`);
    out = out.split(`${written(name)}!`).join(`${written(was)}!`);
  }
  return out;
}

/** The positions that are still in order: the longest run of them that only goes up. The others moved. */
function inOrder(positions: number[]): Set<number> {
  const tails: number[] = [];
  const back = new Map<number, number | undefined>();
  for (const p of positions) {
    let [lo, hi] = [0, tails.length];
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < p) lo = mid + 1;
      else hi = mid;
    }
    back.set(p, tails[lo - 1]);
    tails[lo] = p;
  }
  const out = new Set<number>();
  for (let p = tails.at(-1); p !== undefined; p = back.get(p)) out.add(p);
  return out;
}

/** "3 cells, 2 new rows and 1 deleted column". Empty when nothing changed. */
export function describe(c: Counts): string {
  const some = (n: number, one: string, many = `${one}s`) => (n ? [`${n.toLocaleString('en-US')} ${n === 1 ? one : many}`] : []);
  const list = [
    ...some(c.cells, 'cell'),
    ...some(c.rowsAdded, 'new row'),
    ...some(c.rowsRemoved, 'deleted row'),
    ...some(c.rowsMoved, 'moved row'),
    ...some(c.columnsAdded, 'new column'),
    ...some(c.columnsRemoved, 'deleted column'),
    ...some(c.sheets, 'sheet'),
  ];
  return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : (list[0] ?? '');
}

/** At most this many changes are listed for one version in History. */
const LISTED = 200;

/** The changes as before and after text, "B12: 45" and "B12: 54", for History. */
export function listChanges(diff: SheetsDiff): [string, string][] {
  const many = diff.sheets.length > 1;
  const out: [string, string][] = [];
  for (const s of diff.sheets) {
    const at = many ? `${s.name}, ` : '';
    if (s.was) out.push([`Sheet ${s.was}`, `Sheet ${s.name}`]);
    if (s.kind === 'added') out.push(['', `New sheet ${s.name}, ${s.rows.length} ${s.rows.length === 1 ? 'row' : 'rows'}`]);
    if (s.kind === 'removed') out.push([`Sheet ${s.name}, ${s.rows.length} ${s.rows.length === 1 ? 'row' : 'rows'}`, '']);
    if (s.kind !== 'same') continue;
    for (const c of s.columns) {
      if (c.before === undefined) out.push(['', `${at}new column ${columnName(c.after!)}`]);
      if (c.after === undefined) out.push([`${at}column ${columnName(c.before!)}`, '']);
    }
    for (const r of s.rows) {
      const whole = (side: 'before' | 'after') => `${at}row ${r[side]}: ${r.cells.flatMap((c) => c[side]?.[1] ?? []).join(' | ')}`;
      if (r.kind === 'added') out.push(['', whole('after')]);
      if (r.kind === 'removed') out.push([whole('before'), '']);
      if (r.moved) out.push([`${at}row ${r.before}`, `${at}moved to row ${r.after}`]);
      if (r.kind !== 'changed') continue;
      r.cells.forEach((c, i) => {
        if (c.kind !== 'changed') return;
        const text = (cell: Cell | undefined, column: number, row: number) => (cell ? `${at}${columnName(column)}${row}: ${shown(cell, c)}` : '');
        out.push([text(c.before, s.columns[i].before!, r.before!), text(c.after, s.columns[i].after!, r.after!)]);
      });
    }
  }
  if (out.length <= LISTED) return out;
  return [...out.slice(0, LISTED), ['', `And ${(out.length - LISTED).toLocaleString('en-US')} more changes`]];
}

/** A changed cell's text, with its formula when that's what changed. */
export function shown(cell: Cell, { before, after }: CellDiff): string {
  const formula = cell[2] && !cell[1].startsWith('=') && before?.[2] !== after?.[2];
  return formula ? `${cell[1]} (=${cell[2]})` : cell[1];
}
