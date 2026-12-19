import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { PageSkeleton } from '@/components/app/Skeleton';
import { surveyDraft } from '@/lib/demo';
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
  return <Editor draft={surveyDraft} documentTitle={document.title} base={base} />;
}
