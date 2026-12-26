import { ArrivalToast } from '@/components/app/ArrivalToast';
import Link from 'next/link';
import { Suspense } from 'react';
import { EmptyState } from '@/components/app/EmptyState';
import { colour } from '@/lib/demo';
import { getContent, type MainVersion, type MyDraft, type WaitingDraft } from '@/lib/data';
import type { Block, Run } from '@/lib/versioning/types';
import { LoadingCard } from '@/components/app/BusyScreen';
import { FILES, kindOf } from '@/lib/files';
import { SheetTables } from './SheetTables';
import { StartDraft } from './StartDraft';
import { OpeningDocument, WordPages } from './WordPages';
import './document.css';
import { SideColumn } from '@/components/app/SideColumn';

/**
 * A real document's main version, read-only: the paper on its sheet, who
 * saved this version and when, and your own drafts of it (or a way to start one).
 */
export function MainDocument({
  title,
  main,
  drafts,
  waiting,
  owner,
  ids,
  base,
  projectHref,
}: {
  title: string;
  main: MainVersion;
  drafts: MyDraft[];
  waiting: WaitingDraft[];
  owner: boolean;
  ids: { project: string; document: string };
  base: string;
  projectHref: string;
}) {
  const writing = drafts.filter((d) => d.status === 'open' || d.status === 'sent_back');
  const kind = kindOf(main.file);
  // The text comes after the rest of the page: a Word file only needs it if its pages can't be drawn.
  const sheet = (
    <Suspense fallback={kind === 'sheet' ? <LoadingCard title="Opening the spreadsheet" steps={['Getting its newest version']} /> : <OpeningDocument />}>
      <Sheet title={title} main={main} />
    </Suspense>
  );
  return (
    <main className="wide opened">
      <ArrivalToast param="merged" text="Merged into the main document" />
      <ArrivalToast param="sentback" text="Draft sent back with your note" />
      <div className="page-head">
        <div>
          <h1>{title}</h1>
          <p className="lede">
            The main document, version {main.number}
            {main.by ? `, saved by ${main.by.name}` : ''}. {main.when}.
          </p>
        </div>
        <div className="actions">
          {main.file && (
            // A plain link: the route answers with the file, so there's nothing to prefetch.
            <a className="btn" href={`${base}/download`}>
              Download .{FILES[kind ?? 'word'].ext}
            </a>
          )}
          <Link className="btn" href={`${base}/history`}>
            History
          </Link>
          <StartDraft projectId={ids.project} documentId={ids.document} primary={writing.length === 0} />
          {/* Already writing: picking it back up is the likely next step. */}
          {writing[0] && (
            <Link className="btn primary" href={`${base}/write/${writing[0].id}`}>
              Continue your draft
            </Link>
          )}
        </div>
      </div>

      <div className="layout">
        {kind === 'word' ? <WordPages src={`${base}/download?version=${main.id}`} label={`${title}, main version ${main.number}`} fallback={sheet} /> : sheet}

        <SideColumn>
          {waiting.length > 0 && (
            <section className="card">
              <div className="card-h">
                <h2>{owner ? 'Waiting for your review' : 'Waiting for review'}</h2>
              </div>
              <ul className="versions">
                {waiting.map((d) => (
                  <li key={d.id}>
                    <Link href={`${base}/drafts/${d.id}`}>{d.name}</Link>
                    <div className="meta">
                      {d.by ? `${d.by.name}, ` : ''}
                      {d.when.replace(/^(Today|Yesterday)/, (w) => w.toLowerCase())}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {drafts.length > 0 && (
            <section className="card">
              <div className="card-h">
                <h2>Your drafts</h2>
              </div>
              <ul className="versions">
                {drafts.map((d) => (
                  <li key={d.id}>
                    <Link href={`${base}/write/${d.id}`}>{d.name}</Link>
                    <div className="meta">
                      {DRAFT_STATUS[d.status]}, {d.when.replace(/^(Today|Yesterday)/, (w) => w.toLowerCase())}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {main.by && (
            <section className={`notice ${colour(main.by)}`}>
              <span className="av" aria-hidden="true">
                {main.by.name[0]}
              </span>
              <div className="min-w-0 flex-1">
                <h2>Version {main.number}</h2>
                {main.note && main.number > 1 && <p className="text-ink">“{main.note}”</p>}
                <p>
                  Saved by {main.by.name}. {main.when}.
                </p>
              </div>
            </section>
          )}
          <p className="meta m-0 px-1">
            Everyone in this project can read the main document. Changes come in through drafts: write in your own, then submit it or merge it.{' '}
            <Link href={projectHref}>Back to the project</Link>
          </p>
        </SideColumn>
      </div>
    </main>
  );
}

const DRAFT_STATUS = { open: 'Being written', submitted: 'Waiting for review', sent_back: 'Sent back to you', merged: 'Merged' } as const;

/** The version's text on its sheet. */
async function Sheet({ title, main }: { title: string; main: MainVersion }) {
  const content = await getContent(main.id);
  if (kindOf(main.file) === 'sheet') return <SheetTables doc={content} label={`${title}, main version ${main.number}`} />;
  if (content.length === 0) {
    return (
      <section className="card">
        <EmptyState icon="documents" title="A blank page">
          Nothing has been written yet. Start a draft to write the first version.
        </EmptyState>
      </section>
    );
  }
  return (
    <article className="sheet" aria-label={`${title}, main version ${main.number}`}>
      <p className="doc-title">{title}</p>
      {content.map((b) => (
        <BlockView key={b.id} block={b} />
      ))}
    </article>
  );
}

/** One paragraph or heading, read-only. */
export function BlockView({ block }: { block: Block }) {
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
