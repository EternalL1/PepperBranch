import type { ReactNode } from 'react';
import type { Cell, Doc } from '@/lib/versioning/types';
import { blockText } from '@/lib/versioning/types';
import { columnName } from '@/lib/xlsx/formula';
import { type CellDiff, type RowDiff, type SheetDiff, type SheetsDiff, shown } from '@/lib/xlsx/diff';
import { sheetsOf } from '@/lib/xlsx/match';
import { AtFirstChange, DiffTools } from './DiffTools';
import { SheetTabs } from './SheetTabs';
import './sheet.css';

/** More rows than this make a page slow to open; the rest are in the file. */
const SHOWN = 500;

/** A spreadsheet's values as tables, read-only, one for each sheet. */
export function SheetTables({ doc, label }: { doc: Doc; label: string }) {
  const sheets = sheetsOf(doc);
  return (
    <section className="grid-sheet" aria-label={label}>
      <SheetTabs tabs={sheets.map((s) => ({ id: s.head.id, name: blockText(s.head) }))}>
        {sheets.map((s) => {
          const columns = Array.from({ length: s.rows.reduce((n, r) => Math.max(n, r.cells!.at(-1)![0] + 1), 0) }, (_, i) => i);
          if (!s.rows.length) return <p key={s.head.id} className="meta grid-empty">This sheet is empty.</p>;
          return (
            <div key={s.head.id}>
              <Grid name={blockText(s.head)} columns={columns.map((c) => ({ key: c, name: columnName(c) }))}>
                {s.rows.slice(0, SHOWN).map((r) => {
                  const at = new Map(r.cells!.map((c) => [c[0], c]));
                  return (
                    <tr key={r.id}>
                      <th scope="row">{r.row}</th>
                      {columns.map((c) => (
                        <Plain key={c} cell={at.get(c)} />
                      ))}
                    </tr>
                  );
                })}
              </Grid>
              {s.rows.length > SHOWN && (
                <p className="meta grid-empty">
                  The first {SHOWN} of {s.rows.length.toLocaleString('en-US')} rows. Download the file to see the rest.
                </p>
              )}
            </div>
          );
        })}
      </SheetTabs>
    </section>
  );
}

/** Unchanged rows shown on each side of a change, so you can tell where it is. */
const AROUND = 2;

/**
 * What changed in a spreadsheet, in one table: the old value struck through
 * beside the new one. Rows that didn't change are folded away, apart from the
 * first one (usually the headings) and those next to a change.
 */
export function SheetChanges({ diff, before, after, locked = false, atChange = false }: { diff: SheetsDiff; before: string; after: string; locked?: boolean; atChange?: boolean }) {
  const first = diff.sheets.findIndex((s) => s.changes > 0);
  const results = diff.sheets.some((s) => s.rows.some((r) => r.cells.some((c) => c.kind === 'result')));
  return (
    <section className="diff grid-diff" aria-label="Changes" data-locked={locked || undefined}>
      <div className="grid-key">
        <p className="meta">
          <del>Struck out</del> is {before}. <ins>Highlighted</ins> is {after}.{results && ' Grey is a formula whose result changed by itself.'}
        </p>
        {diff.changes > 0 && <DiffTools />}
      </div>
      <div className="grid-sheet">
        <SheetTabs start={Math.max(0, first)} tabs={diff.sheets.map((s) => ({ id: s.id, name: s.name, note: s.kind === 'added' ? 'New' : s.kind === 'removed' ? 'Deleted' : s.changes ? String(s.changes) : undefined }))}>
          {diff.sheets.map((s) => (
            <Changes key={s.id} sheet={s} />
          ))}
        </SheetTabs>
      </div>
      {atChange && <AtFirstChange />}
    </section>
  );
}

function Changes({ sheet }: { sheet: SheetDiff }) {
  const { columns, rows } = sheet;
  const note = sheet.kind === 'added' ? 'This sheet is new.' : sheet.kind === 'removed' ? 'This sheet was deleted.' : sheet.was ? `This sheet was called ${sheet.was}.` : null;
  // A new or deleted column's values are changes too, though it counts as one.
  const lone = columns.flatMap((c, i) => (sheet.kind === 'same' && (c.before === undefined || c.after === undefined) ? [i] : []));
  const matters = (r: RowDiff, at: number) => r.kind !== 'same' || r.moved || r.cells.some((c) => c.kind === 'result') || (at < SHOWN && lone.some((i) => r.cells[i].before ?? r.cells[i].after));
  // Which rows show: the first, and the ones near a change.
  const show = new Uint8Array(rows.length);
  if (rows.length) show[0] = 1;
  rows.forEach((r, i) => matters(r, i) && show.fill(1, Math.max(0, i - AROUND), i + AROUND + 1));

  // One row on its own takes no more room than saying it's hidden.
  show.forEach((s, i) => !s && (i === 0 || show[i - 1]) && (i === rows.length - 1 || show[i + 1]) && (show[i] = 1));

  const body: ReactNode[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (show[i]) {
      body.push(<Row key={rows[i].id} row={rows[i]} sheet={sheet} />);
      continue;
    }
    let n = i;
    while (n < rows.length && !show[n]) n++;
    body.push(
      <tr key={`fold-${rows[i].id}`} className="grid-fold">
        <td colSpan={columns.length + 1}>
          {(n - i).toLocaleString('en-US')} rows with no {lone.length > 0 && 'other '}changes
        </td>
      </tr>,
    );
    i = n - 1;
  }
  return (
    <div>
      {note && <p className="meta grid-empty">{note}</p>}
      {rows.length ? (
        <Grid
          name={sheet.name}
          columns={columns.map((c, i) => ({
            key: i,
            name: columnName(c.after ?? c.before!),
            kind: sheet.kind !== 'same' ? undefined : c.before === undefined ? 'added' : c.after === undefined ? 'removed' : undefined,
          }))}
        >
          {body}
        </Grid>
      ) : (
        <p className="meta grid-empty">This sheet is empty.</p>
      )}
    </div>
  );
}

function Row({ row, sheet }: { row: RowDiff; sheet: SheetDiff }) {
  const change = row.kind !== 'same' || row.moved;
  const label = { same: row.moved ? 'Moved' : '', changed: 'Changed', added: 'New', removed: 'Deleted' }[row.kind];
  return (
    <tr data-kind={row.kind} data-change={change || undefined}>
      <th scope="row">
        {row.after ?? row.before}
        {label && <span className="sr-only"> {label}</span>}
        {row.moved && <span className="grid-moved">was {row.before}</span>}
      </th>
      {row.cells.map((c, i) => {
        const column = sheet.columns[i];
        // The whole row or column is new or gone.
        const whole = row.kind === 'added' || row.kind === 'removed' ? row.kind : sheet.kind !== 'same' ? undefined : column.before === undefined ? 'added' : column.after === undefined ? 'removed' : undefined;
        if (whole) {
          const cell = c.after ?? c.before;
          return (
            <td key={i} data-kind={whole} data-number={isNumber(cell) || undefined} title={formula(cell)}>
              {cell && (whole === 'added' ? <ins>{cell[1]}</ins> : <del>{cell[1]}</del>)}
            </td>
          );
        }
        if (c.kind === 'same') return <Plain key={i} cell={c.after} />;
        return <Changed key={i} cell={c} />;
      })}
    </tr>
  );
}

function Changed({ cell }: { cell: CellDiff }) {
  const { before, after, kind } = cell;
  if (kind === 'result') {
    return (
      <td data-kind="result" data-number={isNumber(after) || undefined} title={formula(after)}>
        <span className="grid-was">{before?.[1]}</span> {after?.[1]}
      </td>
    );
  }
  return (
    <td data-kind="changed" data-number={(isNumber(after) && isNumber(before)) || undefined}>
      {before && <del>{shown(before, cell)}</del>} {after && <ins>{shown(after, cell)}</ins>}
    </td>
  );
}

function Plain({ cell }: { cell: Cell | undefined }) {
  return (
    <td data-number={isNumber(cell) || undefined} title={formula(cell)}>
      {cell?.[1]}
    </td>
  );
}

function Grid({ name, columns, children }: { name: string; columns: { key: number; name: string; kind?: 'added' | 'removed' }[]; children: ReactNode }) {
  return (
    // Focusable, so it can be scrolled with the keyboard.
    <div className="grid-scroll" tabIndex={0} role="region" aria-label={`Sheet ${name}`}>
      <table>
        <thead>
          <tr>
            <td />
            {columns.map((c) => (
              <th key={c.key} scope="col" data-kind={c.kind}>
                {c.name}
                {c.kind && <span className="sr-only">{c.kind === 'added' ? ' New' : ' Deleted'}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const isNumber = (cell: Cell | undefined) => !!cell && /^-?\d+(\.\d+)?(e[+-]\d+)?%?$/i.test(cell[1]);
const formula = (cell: Cell | undefined) => (cell?.[2] ? `=${cell[2]}` : undefined);
