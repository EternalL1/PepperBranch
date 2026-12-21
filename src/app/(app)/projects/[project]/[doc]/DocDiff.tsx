import type { DiffRow, DocDiff as Diff } from '@/lib/versioning/diff';
import type { Block, Run } from '@/lib/versioning/types';
import { DiffTools } from './DiffTools';

/**
 * A draft's changes side by side with where it started. Changed paragraphs
 * show the words removed and added; long stretches that didn't change fold
 * into one line so the changes stand out.
 */
export function DocDiff({
  diff,
  before,
  after,
  locked = false,
}: {
  diff: Diff;
  before: { title: string; meta: string };
  after: { title: string; meta: string };
  locked?: boolean;
}) {
  const count = (kind: DiffRow['kind']) => diff.rows.filter((r) => r.kind === kind).length;
  const added = count('added');
  const removed = count('removed');
  const changed = count('changed') + count('formatting');
  const moved = diff.rows.filter((r) => r.kind === 'same' && r.moved).length;
  const words = wordCounts(diff.rows);
  const said = [
    changed && `${changed} ${changed === 1 ? 'paragraph' : 'paragraphs'} changed`,
    added && `${added} added`,
    removed && `${removed} removed`,
    moved && `${moved} moved`,
  ].filter(Boolean);
  // Five squares, like GitHub's: how much of the change is new words and how much is words taken out.
  const total = words.ins + words.del;
  const blue = total ? Math.round((5 * words.ins) / total) : 0;
  return (
    <section className="card diff" aria-label="Changes" data-locked={locked || undefined} data-view="split">
      {diff.changes > 0 && (
        <div className="diff-bar">
          <p className="diff-sum">{said.join(' · ')}</p>
          <span className="diff-words" title={`${words.ins} words added, ${words.del} removed`}>
            <span className="n-add">+{words.ins}</span>
            <span className="n-del">−{words.del}</span>
            <span className="sr-only">words</span>
            <span className="blocks" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <i key={i} className={!total ? '' : i < blue ? 'in' : 'out'} />
              ))}
            </span>
          </span>
          <DiffTools />
        </div>
      )}
      <div className="diff-cols">
        <div>
          <strong>{before.title}</strong>
          <span className="meta">{before.meta}</span>
        </div>
        <div>
          <strong>{after.title}</strong>
          <span className="meta">{after.meta}</span>
        </div>
      </div>
      {groups(diff.rows).map((g, i) =>
        g.kind === 'folded' ? (
          <p key={i} className="diff-fold meta">
            {g.count === 1 ? '1 paragraph' : `${g.count} paragraphs`} unchanged
          </p>
        ) : (
          <Row key={g.row.id} row={g.row} />
        ),
      )}
      {diff.changes === 0 && <p className="diff-fold meta">No changes yet.</p>}
    </section>
  );
}

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Words put in and taken out across the whole diff. */
function wordCounts(rows: DiffRow[]) {
  let ins = 0;
  let del = 0;
  for (const row of rows) {
    if (row.kind === 'added') ins += wordsIn(row.after.runs.map((r) => r.text).join(''));
    else if (row.kind === 'removed') del += wordsIn(row.before.runs.map((r) => r.text).join(''));
    else if (row.kind === 'changed')
      for (const part of row.parts) {
        if (part.op === 'ins') ins += wordsIn(part.text);
        if (part.op === 'del') del += wordsIn(part.text);
      }
  }
  return { ins, del };
}

type Group = { kind: 'row'; row: DiffRow } | { kind: 'folded'; count: number };

/** Unchanged paragraphs stay visible next to a change, as context; the rest fold. */
function groups(rows: DiffRow[]): Group[] {
  const changed = rows.map((r) => r.kind !== 'same' || r.moved);
  const keep = rows.map((_, i) => changed[i] || changed[i - 1] || changed[i + 1]);
  const out: Group[] = [];
  rows.forEach((row, i) => {
    if (keep[i]) out.push({ kind: 'row', row });
    else if (out.at(-1)?.kind === 'folded') (out.at(-1) as { count: number }).count++;
    else out.push({ kind: 'folded', count: 1 });
  });
  return out;
}

function Row({ row }: { row: DiffRow }) {
  const label = { same: '', changed: 'Changed', formatting: 'Formatting changed', added: 'Added', removed: 'Removed' }[row.kind];
  return (
    <div className={`diff-row${row.kind === 'same' ? ' same' : ''}`} data-kind={row.kind} aria-label={label || undefined}>
      <div>
        <span className="sign" aria-hidden="true">
          {row.kind === 'same' || row.kind === 'added' ? '' : '−'}
        </span>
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
        <span className="sign" aria-hidden="true">
          {row.kind === 'same' || row.kind === 'removed' ? '' : '+'}
        </span>
        {row.kind === 'removed' ? null : row.kind === 'changed' ? (
          <Text block={row.after}>
            {row.parts.map((part, i) =>
              part.op === 'del' ? null : part.op === 'ins' ? (
                <ins key={i} className="author-ins">
                  {part.text}
                </ins>
              ) : (
                <span key={i}>{part.text}</span>
              ),
            )}
          </Text>
        ) : row.kind === 'added' ? (
          <Text block={row.after}>
            <ins className="author-ins">
              <Runs runs={row.after.runs} />
            </ins>
          </Text>
        ) : (
          <Text block={row.after} />
        )}
        {'moved' in row && row.moved && <span className="meta block">Moved</span>}
      </div>
    </div>
  );
}

/** A paragraph or heading in the diff, with its own runs unless given other content. */
function Text({ block, children }: { block: Block; children?: React.ReactNode }) {
  const content = children ?? <Runs runs={block.runs} />;
  if (block.type === 'heading') return <p className="doc diff-h">{content}</p>;
  return <p className="doc">{content}</p>;
}

function Runs({ runs }: { runs: Run[] }) {
  return runs.map((r, i) => {
    let node: React.ReactNode = r.text;
    if (r.italic) node = <em>{node}</em>;
    if (r.bold) node = <strong>{node}</strong>;
    return <span key={i}>{node}</span>;
  });
}
