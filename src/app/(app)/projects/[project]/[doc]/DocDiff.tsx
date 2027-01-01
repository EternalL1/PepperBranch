import type { ReactNode } from 'react';
import type { DiffRow, DocDiff as Diff } from '@/lib/versioning/diff';
import { type Block, type Doc, type Run, blockText } from '@/lib/versioning/types';
import { AtFirstChange, DiffTools } from './DiffTools';
import { pageMarks } from './pageMarks';
import { WordDiff } from './WordDiff';

/**
 * A draft's changes as two pages side by side: where it started, and the
 * draft. Each paragraph sits level with its match; removed words are struck
 * through, added words highlighted.
 *
 * With `files` (both versions' Word files, and the text each was read as), the
 * two pages are the files' real pages, with the changes marked on them.
 */
export function DocDiff({
  diff,
  before,
  after,
  locked = false,
  files,
  atChange,
}: {
  diff: Diff;
  before: { title: string; meta: string };
  after: { title: string; meta: string };
  locked?: boolean;
  files?: { before: { src: string; doc: Doc }; after: { src: string; doc: Doc } };
  /** Opens at the first change, in a box that scrolls on its own. */
  atChange?: boolean;
}) {
  const rows = (
    <div className="diff-scroll">
      <div className="diff-pages">
        {diff.rows.map((row) => (
          <Row key={row.id} row={row} />
        ))}
      </div>
      {atChange && <AtFirstChange />}
    </div>
  );
  const marks = files && pageMarks(diff, files.before.doc, files.after.doc);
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
          {diff.changes > 0 && <DiffTools total={diff.changes} />}
        </div>
      </div>
      {files && marks ? (
        <WordDiff
          atChange={atChange}
          before={{ src: files.before.src, label: `${before.title}: ${before.meta}`, marks: marks.before, texts: files.before.doc.map(blockText) }}
          after={{ src: files.after.src, label: `${after.title}: ${after.meta}`, marks: marks.after, texts: files.after.doc.map(blockText) }}
        >
          {rows}
        </WordDiff>
      ) : (
        rows
      )}
    </section>
  );
}

function Row({ row }: { row: DiffRow }) {
  const picture = row.kind === 'formatting' && row.before.image !== row.after.image;
  const label = picture ? 'Picture changed' : { same: '', changed: 'Changed', formatting: 'Formatting changed', notes: 'Footnotes changed', added: 'Added', removed: 'Removed' }[row.kind];
  return (
    <>
      <div className="diff-row" data-kind={row.kind} data-change={row.kind !== 'same' || row.moved || undefined} aria-label={label || undefined}>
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
          {picture && <span className="meta block">New picture</span>}
          {row.kind === 'notes' && <span className="meta block">Footnotes changed</span>}
          {'moved' in row && row.moved && <span className="meta block">Moved</span>}
        </div>
      </div>
    </>
  );
}

/** A paragraph or heading in the diff, with its own runs unless given other content. */
function Text({ block, children }: { block: Block; children?: ReactNode }) {
  const content = children ?? <Runs runs={block.runs} />;
  return <p className={block.type === 'heading' ? 'doc diff-h' : 'doc'}>{content}</p>;
}

export function Runs({ runs }: { runs: Run[] }) {
  return runs.map((r, i) => {
    let node: ReactNode = r.text;
    if (r.italic) node = <em>{node}</em>;
    if (r.bold) node = <strong>{node}</strong>;
    return <span key={i}>{node}</span>;
  });
}
