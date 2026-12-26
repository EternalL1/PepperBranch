/**
 * Reads an Excel file (.xlsx) into a document we can compare: a heading for
 * each sheet, then a paragraph for each row with anything in it (Block.cells).
 * The file itself is kept as it is.
 *
 * - A cell is what it holds, with its formula. Dates and percentages are
 *   written as such; other numbers in full, not rounded to what the cell shows.
 * - Formatting, charts, pictures, comments and merged cells aren't compared.
 * - Hidden sheets are read too, so nothing changes unseen.
 */

import type { Element } from '@xmldom/xmldom';
import { DOMParser } from '@xmldom/xmldom';
import { unzipSync } from 'fflate';
import type { Cell, Doc } from '../versioning/types';
import { newId } from '../versioning/ids';
import { MAX_BLOCKS } from '../versioning/validate';
import { columnIndex, moveRefs } from './formula';

/** The most the parts we read may unpack to, so a tiny file can't unpack to gigabytes. */
const MAX_UNPACKED = 60 * 1024 * 1024;
export const MAX_COLUMNS = 200;
/** The database takes 2 MB of text for a version (check_doc). */
const MAX_SAVED = 1_950_000;

export type XlsxProblem = 'not-xlsx' | 'macros' | 'too-big' | 'too-wide';

export class XlsxError extends Error {
  constructor(readonly problem: XlsxProblem) {
    super(problem);
  }
}

export function xlsxMessage(name: string, e: XlsxError): string {
  switch (e.problem) {
    case 'macros':
      return `${name} has macros, which vDocs can’t keep. In Excel, save it as an Excel Workbook (.xlsx) and try again.`;
    case 'too-big':
      return `${name} has too much in it to compare. The most is about ${MAX_BLOCKS.toLocaleString('en-US')} rows across all its sheets.`;
    case 'too-wide':
      return `${name} has more than ${MAX_COLUMNS} columns, which is too wide to compare.`;
    default:
      return `${name} doesn’t look like an Excel file, or it has a password. Save it as .xlsx without a password and try again.`;
  }
}

export function readXlsx(bytes: Uint8Array, makeId: () => string = newId): Doc {
  const parts = unzip(bytes);
  const workbookPath = target(parts, '', 'officeDocument');
  if (!workbookPath) throw new XlsxError('not-xlsx');
  const workbook = parse(parts[workbookPath]);
  const rels = relations(parts, workbookPath);
  const strings = [...rels.values()].find((r) => r.type === 'sharedStrings');
  const shared = strings && parts[strings.path] ? all(parse(parts[strings.path]), 'si').map(richText) : [];
  const styles = [...rels.values()].find((r) => r.type === 'styles');
  const formats = styles && parts[styles.path] ? numberFormats(parse(parts[styles.path])) : [];
  const from1904 = all(workbook, 'workbookPr').some((p) => isTrue(p.getAttribute('date1904')));

  const doc: Doc = [];
  for (const sheet of all(workbook, 'sheet')) {
    const rel = rels.get(attribute(sheet, 'id') ?? '');
    // A chart on a tab of its own has no cells.
    if (rel?.type !== 'worksheet' || !parts[rel.path]) continue;
    doc.push({ id: makeId(), type: 'heading', level: 1, runs: [{ text: sheet.getAttribute('name') || 'Sheet' }] });
    for (const { row, cells } of readRows(parse(parts[rel.path]), shared, formats, from1904)) {
      doc.push({ id: makeId(), type: 'paragraph', runs: [{ text: cells.map((c) => c[1]).join(' | ') }], cells, row });
      if (doc.length > MAX_BLOCKS) throw new XlsxError('too-big');
    }
  }
  if (!doc.length) throw new XlsxError('not-xlsx');
  const extras = extrasOf(parts);
  if (extras) doc[0].extras = extras;
  // The database counts a space after each comma and colon.
  const json = JSON.stringify(doc);
  if (new TextEncoder().encode(json).length + (json.match(/[,:]/g)?.length ?? 0) > MAX_SAVED) throw new XlsxError('too-big');
  return doc;
}

type Format = 'date' | 'time' | 'datetime' | 'percent' | null;

function readRows(sheet: Element, shared: string[], formats: Format[], from1904: boolean): { row: number; cells: Cell[] }[] {
  const out: { row: number; cells: Cell[] }[] = [];
  const formulas = new Map<string, { formula: string; row: number; column: number }>();
  let row = 0;
  const data = all(sheet, 'sheetData')[0];
  for (const r of data ? children(data, 'row') : []) {
    row = Number(r.getAttribute('r')) || row + 1;
    let column = -1;
    const cells: Cell[] = [];
    for (const c of children(r, 'c')) {
      const at = /^[A-Z]+/i.exec(c.getAttribute('r') ?? '');
      column = at ? columnIndex(at[0]) : column + 1;
      const formula = formulaOf(c, row, column, formulas);
      const value = valueOf(c, shared, formats, from1904);
      // Saved by an app that doesn't work formulas out: the formula stands for its result.
      const text = value || (formula ? `=${formula}` : '');
      if (!text.trim()) continue;
      if (column >= MAX_COLUMNS) throw new XlsxError('too-wide');
      cells.push(formula ? [column, text, formula] : [column, text]);
    }
    if (cells.length) out.push({ row, cells });
    if (out.length > MAX_BLOCKS) throw new XlsxError('too-big');
  }
  return out;
}

function formulaOf(c: Element, row: number, column: number, shared: Map<string, { formula: string; row: number; column: number }>): string | undefined {
  const f = children(c, 'f')[0];
  if (!f) return undefined;
  const text = f.textContent ?? '';
  const id = f.getAttribute('si');
  if (f.getAttribute('t') !== 'shared' || !id) return text || undefined;
  if (text) {
    shared.set(id, { formula: text, row, column });
    return text;
  }
  // A formula filled down is written once; the other cells point at it, moved by how far they are from it.
  const first = shared.get(id);
  if (!first) return undefined;
  return moveRefs(first.formula, {
    column: (n, _, fixed) => (fixed ? n : Math.max(0, n + column - first.column)),
    row: (n, _, fixed) => (fixed ? n : Math.max(1, n + row - first.row)),
  });
}

function valueOf(c: Element, shared: string[], formats: Format[], from1904: boolean): string {
  const type = c.getAttribute('t');
  if (type === 'inlineStr') return tidy(children(c, 'is').map(richText).join(''));
  const v = children(c, 'v')[0]?.textContent ?? '';
  if (!v) return '';
  if (type === 's') return shared[Number(v)] ?? '';
  if (type === 'b') return isTrue(v) ? 'TRUE' : 'FALSE';
  if (type === 'str' || type === 'e' || type === 'd') return tidy(v);
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  const format = formats[Number(c.getAttribute('s') ?? 0)] ?? null;
  if (format === 'percent') return `${plain(n * 100, 12)}%`;
  if (format && n >= 0 && n < 2_958_466) return dateText(n, format, from1904);
  // 15 digits is what Excel keeps; past that it's noise, like 0.30000000000000004.
  return plain(n, 15);
}

const plain = (n: number, digits: number) => String(Number(n.toPrecision(digits)));
const isTrue = (v: string | null) => v === '1' || v === 'true';
const tidy = (s: string) => s.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');

/** Days since 1900 (or 1904), as a date. Excel counts a February 29, 1900 that never was. */
function dateText(n: number, format: 'date' | 'time' | 'datetime', from1904: boolean): string {
  const days = from1904 ? n + 1462 : n < 60 ? n + 1 : n;
  const iso = new Date(Math.round((days - 25569) * 86400) * 1000).toISOString();
  const seconds = iso.slice(17, 19);
  const time = iso.slice(11, seconds === '00' ? 16 : 19);
  // Hours can run past a day, like 36:30 worked.
  if (format === 'time') return `${String(Math.floor(Math.round(n * 86400) / 3600)).padStart(2, '0')}${time.slice(2)}`;
  return format === 'date' || n % 1 === 0 ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${time}`;
}

/** Each cell style's kind of number, by its place in the list. */
function numberFormats(styles: Element): Format[] {
  const custom = new Map(all(styles, 'numFmt').map((f) => [Number(f.getAttribute('numFmtId')), f.getAttribute('formatCode') ?? '']));
  const list = all(styles, 'cellXfs')[0];
  return (list ? children(list, 'xf') : []).map((xf): Format => {
    const id = Number(xf.getAttribute('numFmtId') ?? 0);
    const code = custom.get(id);
    if (code === undefined) {
      if (id === 9 || id === 10) return 'percent';
      if (id === 22) return 'datetime';
      if ((id >= 18 && id <= 21) || (id >= 45 && id <= 47)) return 'time';
      return (id >= 14 && id <= 17) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58) ? 'date' : null;
    }
    // Only the part for positive numbers, without the text and colours in it.
    const bare = code.replace(/"[^"]*"|\\.|_.|\*./g, '').split(';')[0].replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, '');
    if (/general/i.test(bare)) return null;
    if (bare.includes('%')) return 'percent';
    const date = /[yd]/i.test(bare);
    const time = /[hs]/i.test(bare);
    return date && time ? 'datetime' : time ? 'time' : date || /m/i.test(bare) ? 'date' : null;
  });
}

/** What's in the file besides cells that Google Sheets may change or drop. */
function extrasOf(parts: Record<string, Uint8Array>): string {
  const has = (path: RegExp) => Object.keys(parts).some((p) => path.test(p));
  return [has(/^xl\/charts\//) && 'charts', has(/^xl\/pivotTables\//) && 'pivot tables', has(/^xl\/slicers\//) && 'slicers'].filter(Boolean).join(' and ');
}

/** The parts we read, and the names of the others (with no bytes). */
function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  const names: string[] = [];
  let total = 0;
  let parts: Record<string, Uint8Array>;
  try {
    parts = unzipSync(bytes, {
      filter: (f) => {
        names.push(f.name);
        const read = /\.rels$|^\[Content_Types\]|(^|\/)(workbook|sharedStrings|styles)[^/]*\.xml$|\/worksheets\/[^/]+\.xml$/i.test(f.name);
        if (read) total += f.originalSize;
        return read && total <= MAX_UNPACKED;
      },
    });
  } catch {
    throw new XlsxError('not-xlsx');
  }
  if (names.some((n) => /vbaProject\.bin$/i.test(n))) throw new XlsxError('macros');
  if (total > MAX_UNPACKED) throw new XlsxError('too-big');
  for (const n of names) parts[n] ??= new Uint8Array();
  return parts;
}

type Relation = { type: string; path: string };

/** What a part points at, by id. */
function relations(parts: Record<string, Uint8Array>, path: string): Map<string, Relation> {
  const slash = path.lastIndexOf('/') + 1;
  const folder = path.slice(0, slash);
  const file = parts[`${folder}_rels/${path.slice(slash)}.rels`];
  if (!file?.length) return new Map();
  return new Map(
    all(parse(file), 'Relationship').map((r) => {
      const to = r.getAttribute('Target') ?? '';
      const path = to.startsWith('/') ? to.slice(1) : new URL(to, `http://x/${folder}`).pathname.slice(1);
      return [r.getAttribute('Id') ?? '', { type: (r.getAttribute('Type') ?? '').split('/').pop()!, path: decodeURIComponent(path) }];
    }),
  );
}

function target(parts: Record<string, Uint8Array>, from: string, type: string): string | undefined {
  const found = [...relations(parts, from).values()].find((r) => r.type === type);
  return found && parts[found.path]?.length ? found.path : undefined;
}

function parse(xml: Uint8Array): Element {
  try {
    const dom = new DOMParser({ onError: (level) => { if (level !== 'warning') throw new Error('bad xml'); } }).parseFromString(new TextDecoder().decode(xml), 'text/xml');
    return dom.documentElement!;
  } catch {
    throw new XlsxError('not-xlsx');
  }
}

// By local name: files in the stricter of Excel's two formats use other namespaces.
const all = (el: Element, name: string) => Array.from(el.getElementsByTagNameNS('*', name)) as Element[];

function children(el: Element, name: string): Element[] {
  const out: Element[] = [];
  for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1 && (n as Element).localName === name) out.push(n as Element);
  return out;
}

/** An attribute by its local name, as in r:id. */
function attribute(el: Element, name: string): string | null {
  for (const a of Array.from(el.attributes)) if (a.localName === name && a.prefix) return a.value;
  return null;
}

/** A text's pieces joined, without the reading aids Japanese text can carry. */
function richText(el: Element): string {
  return tidy([...children(el, 't'), ...children(el, 'r').flatMap((r) => children(r, 't'))].map((t) => t.textContent ?? '').join(''));
}
