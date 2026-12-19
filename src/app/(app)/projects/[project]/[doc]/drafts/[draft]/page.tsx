import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { HeadSkeleton } from '@/components/app/Skeleton';
import { documentParams, loadDocument } from '../../load';
import { OwnerReview } from './OwnerReview';

type Props = { params: Promise<{ project: string; doc: string; draft: string }> };

/** The drafts waiting for review. Demo data: only Carl's, on the survey paper. */
export function generateStaticParams() {
  return documentParams().map((p) => ({ ...p, draft: 'carl' }));
}

export const metadata: Metadata = { title: 'Review Carl’s draft · PepperBranch' };

async function load(params: Props['params']) {
  const found = await loadDocument(params);
  if ((await params).draft !== 'carl') notFound();
  return found;
}

/** As the owner: read a submitted draft, then merge it or send it back with a note (design/owner-review.html). */
export default function OwnerReviewPage({ params }: Props) {
  const loaded = load(params);
  return (
    <>
      <DocHeader load={loaded} current="draft" />
      <main className="wide">
        <Suspense fallback={<HeadSkeleton />}>
          <Body load={loaded} />
        </Suspense>
      </main>
    </>
  );
}

async function Body({ load }: { load: ReturnType<typeof loadDocument> }) {
  const { base, project } = await load;
  return <OwnerReview base={base} projectHref={`/projects/${project.id}`} />;
}
