import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { PageSkeleton } from '@/components/app/Skeleton';
import { surveyDraft, surveyHistory } from '@/lib/demo';
import { documentParams, loadDocument, type DocParams } from './load';
import { Editor } from './Editor';

export const generateStaticParams = documentParams;

export async function generateMetadata({ params }: DocParams): Promise<Metadata> {
  const { document } = await loadDocument(params);
  return { title: `${document.title} · PepperBranch` };
}

/** Your private draft of a document (design/editor.html). */
export default function DraftPage({ params }: DocParams) {
  const load = loadDocument(params);
  return (
    <>
      <DocHeader load={load} current="draft" />
      <Suspense
        fallback={
          <main className="wide">
            <PageSkeleton />
          </main>
        }
      >
        <DraftBody load={load} />
      </Suspense>
    </>
  );
}

async function DraftBody({ load }: { load: ReturnType<typeof loadDocument> }) {
  const { document, base } = await load;
  // What changed on main since the draft started: Ana's merge (v2).
  const upstream = surveyHistory.find((e) => e.id === 'v2')!;
  const start = surveyHistory.find((e) => e.main && e.id === `v${surveyDraft.startedFrom.version}`)!;
  return <Editor draft={surveyDraft} upstream={upstream} startText={start.text!} documentTitle={document.title} base={base} />;
}
