import Link from 'next/link';
import { EmptyState } from '@/components/app/EmptyState';
import { colour } from '@/lib/demo';
import type { MainVersion } from '@/lib/data';
import type { Block, Run } from '@/lib/versioning/types';
import './document.css';

/**
 * A real document's main version, read-only: the paper on its sheet, and who
 * saved this version and when. Writing your own draft of it comes next.
 */
export function MainDocument({ title, main, projectHref }: { title: string; main: MainVersion; projectHref: string }) {
  return (
    <main className="wide">
      <div className="page-head">
        <div>
          <h1>{title}</h1>
          <p className="lede">
            The main document, version {main.number}
            {main.by ? `, saved by ${main.by.name}` : ''}. {main.when}.
          </p>
        </div>
      </div>

      <div className="layout">
        {main.content.length > 0 ? (
          <article className="sheet" aria-label={`${title}, main version ${main.number}`}>
            <p className="doc-title">{title}</p>
            {main.content.map((b) => (
              <BlockView key={b.id} block={b} />
            ))}
          </article>
        ) : (
          <section className="card">
            <EmptyState icon="documents" title="A blank page">
              Nothing has been written yet. Once drafts arrive, you’ll write the first version in your own draft and merge it here.
            </EmptyState>
          </section>
        )}

        <aside>
          {main.by && (
            <section className={`notice ${colour(main.by)}`}>
              <span className="av" aria-hidden="true">
                {main.by.name[0]}
              </span>
              <div className="min-w-0 flex-1">
                <h2>Version {main.number}</h2>
                <p>
                  Saved by {main.by.name}. {main.when}.
                </p>
              </div>
            </section>
          )}
          <p className="meta m-0 px-1">
            Everyone in this project can read the main document. Starting your own draft, saving versions and merging come next.{' '}
            <Link href={projectHref}>Back to the project</Link>
          </p>
        </aside>
      </div>
    </main>
  );
}

function BlockView({ block }: { block: Block }) {
  const text = <Runs runs={block.runs} />;
  if (block.type === 'heading') {
    if (block.level === 3) return <h4>{text}</h4>;
    if (block.level === 2) return <h3>{text}</h3>;
    return <h2>{text}</h2>;
  }
  return <p className="read">{text}</p>;
}

function Runs({ runs }: { runs: Run[] }) {
  return runs.map((r, i) => {
    let node: React.ReactNode = r.text;
    if (r.italic) node = <em>{node}</em>;
    if (r.bold) node = <strong>{node}</strong>;
    return <span key={i}>{node}</span>;
  });
}
