import type { ReactNode } from 'react';
import type { DiffRow, DocDiff as Diff } from '@/lib/versioning/diff';
import type { Block, Run } from '@/lib/versioning/types';
import { DiffTools } from './DiffTools';

/**
 * A draft's changes as two pages side by side: where it started, and the
 * draft. Each paragraph sits level with its match; removed words are struck
 * through, added words highlighted. `notes` go under a paragraph on the
 * draft's page (a conflict, say), by the paragraph's id.
 */
export function DocDiff({
  diff,
  before,
  after,
  locked = false,
  notes = {},
}: {
  diff: Diff;
  before: { title: string; meta: string };
  after: { title: string; meta: string };
  locked?: boolean;
  notes?: Record<string, ReactNode>;
}) {
  return (
    <section className="diff" aria-label="Changes" data-locked={locked || undefined}>
      <div className="diff-cols">
        <div>
          <strong>{before.title}</strong>
          <span className="meta">{before.meta}</span>
        </div>
        <div>
          <strong>{after.title}</strong>
          <span className="meta">{after.meta}</span>
          {diff.changes > 0 && <DiffTools />}
        </div>
      </div>
      {diff.changes === 0 && <p className="diff-empty meta">No changes yet.</p>}
      <div className="diff-pages">
        {diff.rows.map((row) => (
          <Row key={row.id} row={row} note={notes[row.id]} />
        ))}
      </div>
    </section>
  );
}

function Row({ row, note }: { row: DiffRow; note?: ReactNode }) {
  const label = { same: '', changed: 'Changed', formatting: 'Formatting changed', added: 'Added', removed: 'Removed' }[row.kind];
  return (
    <>
      <div className="diff-row" data-kind={row.kind} aria-label={label || undefined}>
        <div>
          {row.kind === 'added' ? null : row.kind === 'changed' ? (
            <Text block={row.before}>
              {row.parts.map((part, i) => (part.op === 'ins' ? null : part.op === 'del' ? <del key={i}>{part.text}</del> : <span key={i}>{part.text}</span>))}
            </Text>
          ) : row.kind === 'removed' ? (
            <Text block={row.before}>
              <del>
                <Runs runs={row.before.runs} />
              </del>
            </Text>
          ) : (
            <Text block={row.before} />
          )}
        </div>
        <div>
          {row.kind === 'removed' ? null : row.kind === 'changed' ? (
            <Text block={row.after}>
              {row.parts.map((part, i) => (part.op === 'del' ? null : part.op === 'ins' ? <ins key={i}>{part.text}</ins> : <span key={i}>{part.text}</span>))}
            </Text>
          ) : row.kind === 'added' ? (
            <Text block={row.after}>
              <ins>
                <Runs runs={row.after.runs} />
              </ins>
            </Text>
          ) : (
            <Text block={row.after} />
          )}
          {'moved' in row && row.moved && <span className="meta block">Moved</span>}
        </div>
      </div>
      {note && (
        <div className="diff-row diff-note">
          <div>{note}</div>
        </div>
      )}
    </>
  );
}

/** A paragraph or heading in the diff, with its own runs unless given other content. */
function Text({ block, children }: { block: Block; children?: ReactNode }) {
  const content = children ?? <Runs runs={block.runs} />;
  return <p className={block.type === 'heading' ? 'doc diff-h' : 'doc'}>{content}</p>;
}

function Runs({ runs }: { runs: Run[] }) {
  return runs.map((r, i) => {
    let node: ReactNode = r.text;
    if (r.italic) node = <em>{node}</em>;
    if (r.bold) node = <strong>{node}</strong>;
    return <span key={i}>{node}</span>;
  });
}
