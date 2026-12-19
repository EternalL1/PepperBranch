import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { PageSkeleton } from '@/components/app/Skeleton';
import { documentParams, loadDocument, type DocParams } from '../load';
import { Conflict } from './Conflict';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'Resolve a conflict · PepperBranch' };

/** You and Ana changed the same sentence: choose what the main document says (design/conflict.html). */
export default function ConflictPage({ params }: DocParams) {
  const load = loadDocument(params);
  return (
    <>
      <DocHeader load={load} current="draft" />
      <Suspense
        fallback={
          <main>
            <PageSkeleton />
          </main>
        }
      >
        <ConflictBody load={load} />
      </Suspense>
    </>
  );
}

async function ConflictBody({ load }: { load: ReturnType<typeof loadDocument> }) {
  const { base } = await load;
  return <Conflict base={base} />;
}
