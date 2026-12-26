import { strToU8, zipSync } from 'fflate';
import { describe as group, expect, it } from 'vitest';
import type { Doc } from '../versioning/types';
import { describe, diffSheets, listChanges } from './diff';
import { columnIndex, columnName, moveRefs, tidyFormula } from './formula';
import { matchSheets } from './match';
import { XlsxError, readXlsx } from './read';

type Value = string | number | null | { f: string; v?: string | number };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const xml = (c: Value, at: string) =>
  c === null ? '' : typeof c === 'number' ? `<c r="${at}"><v>${c}</v></c>` : typeof c === 'string' ? `<c r="${at}" t="inlineStr"><is><t>${esc(c)}</t></is></c>` : `<c r="${at}"><f>${esc(c.f)}</f>${c.v === undefined ? '' : `<v>${c.v}</v>`}</c>`;
const rowsXml = (rows: Value[][]) => rows.map((r, i) => `<row r="${i + 1}">${r.map((c, k) => xml(c, columnName(k) + (i + 1))).join('')}</row>`).join('');

/** A small workbook. A sheet is its rows, or the XML inside sheetData. */
function book(sheets: Record<string, Value[][] | string>, more: Record<string, string> = {}): Uint8Array {
  const names = Object.keys(sheets);
  const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const rel = (id: string, type: string, to: string) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${to}"/>`;
  const files: Record<string, string> = {
    '_rels/.rels': `<Relationships>${rel('r1', 'officeDocument', 'xl/workbook.xml')}</Relationships>`,
    'xl/workbook.xml': `<workbook ${main}><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="s${i}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${names.map((_, i) => rel(`s${i}`, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('')}${rel('st', 'styles', '/xl/styles.xml')}${rel('ss', 'sharedStrings', 'sharedStrings.xml')}</Relationships>`,
    ...more,
  };
  names.forEach((n, i) => {
    const s = sheets[n];
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet ${main}><sheetData>${typeof s === 'string' ? s : rowsXml(s)}</sheetData></worksheet>`;
  });
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}
const values = (doc: Doc) => doc.map((b) => (b.cells ? b.cells.map((c) => c[1]) : b.runs[0].text));
const compare = (a: Record<string, Value[][]>, b: Record<string, Value[][]>) => {
  const before = readXlsx(book(a));
  return diffSheets(before, matchSheets(before, readXlsx(book(b))));
};

group('formulas', () => {
  it('names columns', () => {
    expect([0, 25, 26, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
    expect(['A', 'Z', 'aa', 'AAA'].map(columnIndex)).toEqual([0, 25, 26, 702]);
  });
  it('moves addresses, and nothing else', () => {
    const down = (f: string) => moveRefs(f, { column: (n) => n, row: (n) => n + 1 });
    expect(down('SUM(B2:B10)+$C$4')).toBe('SUM(B3:B11)+$C$5');
    expect(down('LOG10(A1)&"B2"&Rate2020')).toBe('LOG10(A2)&"B2"&Rate2020');
    expect(down(`'My sheet'!A1+Data!B2+Table1[A1]`)).toBe(`'My sheet'!A2+Data!B3+Table1[A1]`);
    expect(down('SUM(B:B)+SUM(2:$3)')).toBe('SUM(B:B)+SUM(3:$4)');
  });
  it('ignores how a formula is spaced', () => {
    expect(tidyFormula('_xlfn.sum( a1 , "a b" )')).toBe(tidyFormula('SUM(A1,"a b")'));
  });
});

group('readXlsx', () => {
  it('reads sheets, rows and formulas, leaving out empty rows', () => {
    const doc = readXlsx(book({ Scores: [['Name', 'Score'], [], ['Ana', 3], ['Total', { f: 'SUM(B3)', v: 3 }]], Notes: [] }));
    expect(values(doc)).toEqual(['Scores', ['Name', 'Score'], ['Ana', '3'], ['Total', '3'], 'Notes']);
    expect(doc[3]).toMatchObject({ row: 4, cells: [[0, 'Total'], [1, '3', 'SUM(B3)']] });
  });
  it('writes dates, times, percentages, yes or no and long decimals plainly', () => {
    const styles = `<styleSheet><numFmts><numFmt numFmtId="164" formatCode="[$-409]d mmm yyyy;@"/><numFmt numFmtId="165" formatCode="[h]:mm"/><numFmt numFmtId="166" formatCode="0.0 &quot;days&quot;"/></numFmts><cellXfs>${[0, 14, 164, 9, 165, 166, 22].map((n) => `<xf numFmtId="${n}"/>`).join('')}</cellXfs></styleSheet>`;
    const c = (s: number, v: string) => `<c s="${s}"><v>${v}</v></c>`;
    const row = [c(0, '0.30000000000000004'), c(1, '46382'), c(2, '46382'), c(3, '0.455'), c(4, '1.5'), c(5, '2.5'), c(6, '46382.75'), '<c t="b"><v>1</v></c>', '<c t="e"><v>#DIV/0!</v></c>'].join('');
    expect(values(readXlsx(book({ A: `<row>${row}</row>` }, { 'xl/styles.xml': styles })))[1]).toEqual(['0.3', '2026-12-26', '2026-12-26', '45.5%', '36:00', '2.5', '2026-12-26 18:00', 'TRUE', '#DIV/0!']);
  });
  it('reads shared text and a formula filled down', () => {
    const rows = '<row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="C2"><f t="shared" ref="C2:C3" si="0">A2*$B$1</f><v>1</v></c></row><row r="3"><c r="C3"><f t="shared" si="0"/><v>2</v></c></row>';
    const doc = readXlsx(book({ A: rows }, { 'xl/sharedStrings.xml': '<sst><si><r><t>Two </t></r><r><t>parts</t></r><rPh><t>no</t></rPh></si></sst>' }));
    expect(doc.slice(1).map((b) => b.cells)).toEqual([[[0, 'Two parts']], [[2, '1', 'A2*$B$1']], [[2, '2', 'A3*$B$1']]]);
  });
  it('says what’s wrong with a file it can’t take', () => {
    const problem = (bytes: Uint8Array) => {
      try {
        readXlsx(bytes);
      } catch (e) {
        return (e as XlsxError).problem;
      }
    };
    expect(problem(strToU8('nope'))).toBe('not-xlsx');
    expect(problem(zipSync({ 'word/document.xml': strToU8('<a/>') }))).toBe('not-xlsx');
    expect(problem(book({ A: [['x']] }, { 'xl/vbaProject.bin': 'x' }))).toBe('macros');
    expect(problem(book({ A: Array.from({ length: 5001 }, (_, i) => [i]) }))).toBe('too-big');
    expect(problem(book({ A: '<row r="1"><c r="ZZ1"><v>1</v></c></row>' }))).toBe('too-wide');
  });
  it('names what Google Sheets may change', () => {
    expect(readXlsx(book({ A: [['x']] }, { 'xl/charts/chart1.xml': '<c/>', 'xl/pivotTables/p1.xml': '<c/>' }))[0].extras).toBe('charts and pivot tables');
  });
});

group('comparing', () => {
  const people: Value[][] = [['Name', 'Q1', 'Q2', 'Total'], ...['Ana', 'Ben', 'Cy', 'Dee'].map((n, i): Value[] => [n, i + 1, 5 - i, { f: `B${i + 2}+C${i + 2}`, v: 6 }]), ['Sum', { f: 'SUM(B2:B5)', v: 10 }]];
  const copy = () => structuredClone(people);

  it('finds one edited cell, and only shows the results that follow', () => {
    const b = copy();
    b[2][1] = 9;
    b[2][3] = { f: 'B3+C3', v: 13 };
    b[5][1] = { f: 'SUM(B2:B5)', v: 17 };
    const d = compare({ A: people }, { A: b });
    expect(describe(d.counts)).toBe('1 cell');
    expect(d.sheets[0].rows[2].cells.map((c) => c.kind)).toEqual(['same', 'changed', 'same', 'result']);
    expect(listChanges(d)).toEqual([['B3: 2', 'B3: 9']]);
  });
  it('shows a new row alone, though the rows and formulas below moved', () => {
    const b: Value[][] = [people[0], ['New', 4, 4, { f: 'B2+C2', v: 8 }], ...['Ana', 'Ben', 'Cy', 'Dee'].map((n, i): Value[] => [n, i + 1, 5 - i, { f: `B${i + 3}+C${i + 3}`, v: 6 }]), ['Sum', { f: 'SUM(B3:B6)', v: 10 }]];
    const d = compare({ A: people }, { A: b });
    expect(describe(d.counts)).toBe('1 new row');
  });
  it('shows a new column alone', () => {
    const b = people.map((r, i): Value[] => [r[0], i ? 'x' : 'Group', ...r.slice(1)]);
    ['2', '3', '4', '5'].forEach((n) => (b[Number(n) - 1][4] = { f: `C${n}+D${n}`, v: 6 }));
    b[5][2] = { f: 'SUM(C2:C5)', v: 10 };
    expect(describe(compare({ A: people }, { A: b }).counts)).toBe('1 new column');
    expect(describe(compare({ A: b }, { A: people }).counts)).toBe('1 deleted column');
  });
  it('tells an edited formula from a moved one', () => {
    const b = copy();
    b[5][1] = { f: 'AVERAGE(B2:B5)', v: 2.5 };
    const d = compare({ A: people }, { A: b });
    expect(listChanges(d)).toEqual([['B6: 10 (=SUM(B2:B5))', 'B6: 2.5 (=AVERAGE(B2:B5))']]);
  });
  it('counts a sum replaced by the same number typed in', () => {
    const b = copy();
    b[5][1] = 10;
    expect(describe(compare({ A: people }, { A: b }).counts)).toBe('1 cell');
  });
  it('shows deleted, moved and rewritten rows as such', () => {
    const plain = (rows: string[]) => ({ A: rows.map((r) => r.split(' ')) });
    expect(describe(compare(plain(['a 1 2', 'b 3 4', 'c 5 6']), plain(['a 1 2', 'c 5 6'])).counts)).toBe('1 deleted row');
    expect(describe(compare(plain(['a 1 2', 'b 3 4', 'c 5 6']), plain(['b 3 4', 'c 5 6', 'a 1 2'])).counts)).toBe('1 moved row');
    expect(describe(compare(plain(['a 1 2', 'b 3 4', 'c 5 6']), plain(['a 1 2', 'x 7 8', 'c 5 6'])).counts)).toBe('3 cells');
  });
  it('follows a renamed sheet, and formulas that use it', () => {
    const data = [['a', 1], ['b', 2]] as Value[][];
    const d = compare({ Data: data, Sum: [[{ f: 'SUM(Data!B1:B2)', v: 3 }]] }, { 'Raw data': data, Sum: [[{ f: `SUM('Raw data'!B1:B2)`, v: 3 }]] });
    expect(describe(d.counts)).toBe('1 sheet');
    expect(listChanges(d)).toEqual([['Sheet Data', 'Sheet Raw data']]);
  });
  it('follows a renamed sheet when one edit changed the formulas in every row', () => {
    const shares = (a: number): Value[][] => [['a', a], ['b', 2], ['c', 5]].map(([k, n]) => [k, n, { f: 'B1/SUM(B$1:B$3)', v: (n as number) / (a + 7) }]) as Value[][];
    const d = compare({ Budget: shares(3) }, { 'Budget 2027': shares(7) });
    expect(describe(d.counts)).toBe('1 cell and 1 sheet');
    expect(d.sheets[0].was).toBe('Budget');
  });
  it('tells apart renamed sheets that only differ in their formulas', () => {
    const totals = (column: string, times: number): Value[][] => ['Rice', 'Corn', 'Beans'].map((k, i) => [k, { f: `SUM(Data!${column}${i + 1}:${column}${i + 9})`, v: (i + 1) * times }]);
    const [north, south] = [totals('B', 10), totals('C', 25)];
    expect(describe(compare({ North: north, South: south }, { 'South 2027': south, 'North 2027': north }).counts)).toBe('2 sheets');
    expect(listChanges(compare({ North: north, South: south }, { 'South 2027': south }))).toEqual([['Sheet South', 'Sheet South 2027'], ['Sheet North, 3 rows', '']]);
  });
  it('shows new and deleted sheets', () => {
    const d = compare({ A: people, Old: [['x', 'y']] }, { A: people, New: [['p', 'q'], ['r', 's']] });
    expect(listChanges(d)).toEqual([['', 'New sheet New, 2 rows'], ['Sheet Old, 1 row', '']]);
  });
  it('stays quick on a big sheet, even sorted', () => {
    const rows = Array.from({ length: 4000 }, (_, i): Value[] => [`P${i}`, (i * 7919) % 4001, i % 5, i % 3]);
    const sorted = [...rows].sort((a, b) => (a[1] as number) - (b[1] as number));
    const a = readXlsx(book({ A: rows }));
    const b = readXlsx(book({ A: sorted }));
    const start = performance.now();
    const d = diffSheets(a, matchSheets(a, b));
    expect(performance.now() - start).toBeLessThan(5000);
    expect(d.counts).toMatchObject({ cells: 0, rowsAdded: 0, rowsRemoved: 0 });
  });
});
