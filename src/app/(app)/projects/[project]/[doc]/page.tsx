import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { HeadSkeleton } from '@/components/app/Skeleton';
import { listMyDrafts, listWaiting } from '@/lib/data';
import { practiceDraft, practiceHistory } from '@/lib/demo';
import { documentParams, loadAnyDocument, type DocParams } from './load';
import { MainDocument } from './MainDocument';
import { PracticeDraft } from './PracticeDraft';
import { OpeningDocument } from './WordPages';

export const generateStaticParams = documentParams;

export async function generateMetadata({ params }: DocParams): Promise<Metadata> {
  const { document } = await loadAnyDocument(params);
  return { title: `${document.title} · vDocs` };
}

/** The practice draft, or a real document's main version. */
export default function DraftPage({ params }: DocParams) {
  const load = loadAnyDocument(params);
  return (
    <>
      <DocHeader load={load} current="draft" />
      <Suspense
        fallback={
          <main className="wide opening">
            <HeadSkeleton />
            <div className="layout">
              <OpeningDocument />
            </div>
          </main>
        }
      >
        <DraftBody load={load} />
      </Suspense>
    </>
  );
}

async function DraftBody({ load }: { load: ReturnType<typeof loadAnyDocument> }) {
  const { project, document, base, live } = await load;
  if (live) {
    const [drafts, waiting] = await Promise.all([listMyDrafts(document.id), listWaiting(project, document.id)]);
    return (
      <MainDocument
        title={document.title}
        main={live}
        drafts={drafts}
        waiting={waiting}
        owner={project.role === 'Owner'}
        ids={{ project: project.id, document: document.id }}
        base={base}
        projectHref={`/projects/${project.id}`}
      />
    );
  }
  // What changed on main since the draft started: Ana's merge (v2).
  const upstream = practiceHistory.find((e) => e.id === 'v2')!;
  const mine = practiceHistory.find((e) => e.id === practiceDraft.version)!;
  // A merged change clashes when the draft changed that same sentence too.
  const clashes = upstream.changes.map(([before]) => mine.changes.some(([b]) => b === before));
  return <PracticeDraft draft={practiceDraft} upstream={upstream} clashes={clashes} documentTitle={document.title} base={base} />;
}
