/**
 * Cell addresses inside formulas. Inserting a row changes the formulas below
 * it (SUM(B2:B9) becomes SUM(B2:B10)) though nobody edited them, so formulas
 * are compared after moving the old one's addresses to where those cells are now.
 */

/** 0 → A, 25 → Z, 26 → AA. */
export function columnName(column: number): string {
  let out = '';
  for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
  return out;
}

export function columnIndex(name: string): number {
  return [...name.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
}

const SHEET = String.raw`(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!`;
const CELL = String.raw`\$?[A-Za-z]{1,3}\$?[0-9]{1,7}`;
/** Text in quotes and [table columns] are skipped; then a cell or a range, whole columns, or whole rows, each maybe on another sheet. */
const REFS = new RegExp(
  String.raw`"(?:[^"]|"")*"|\[[^\]]*\]|(?<![\p{L}\p{N}_.$!'])(${SHEET})?(${CELL}(?::${CELL})?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}|\$?[0-9]{1,7}:\$?[0-9]{1,7})(?![\p{L}\p{N}_.(!])`,
  'gu',
);

/** Where a column (from 0) or row (from 1) of a sheet goes. `sheet` is null for the formula's own sheet, `fixed` when it's written with a $. */
export type Move = { column: (n: number, sheet: string | null, fixed: boolean) => number; row: (n: number, sheet: string | null, fixed: boolean) => number };

export function moveRefs(formula: string, move: Move): string {
  return formula.replace(REFS, (whole: string, prefix: string | undefined, ref: string | undefined) => {
    if (!ref) return whole;
    const sheet = prefix ? prefix.slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'") : null;
    const moved = ref.split(':').map((end) => {
      const [, c$, c, r$, r] = /^(\$?)([A-Za-z]*)(\$?)([0-9]*)$/.exec(end)!;
      // In "$5" the $ belongs to the row, though it's matched as the column's.
      const column = c ? c$ + columnName(move.column(columnIndex(c), sheet, !!c$)) : '';
      return column + (r ? (c ? r$ : c$) + move.row(Number(r), sheet, !!(c ? r$ : c$)) : '');
    });
    return (prefix ?? '') + moved.join(':');
  });
}

/** Written the same way whichever app saved it: no spaces, capitals, and no markers for newer functions. Text in quotes stays. */
export function tidyFormula(formula: string): string {
  return formula.replace(/"(?:[^"]|"")*"|'(?:[^']|'')+'|\s+|_xlfn\.|_xlws\.|[^"'\s]/g, (t) => (/^["']/.test(t) ? t : /^(\s|_xl)/.test(t) ? '' : t.toUpperCase()));
}
