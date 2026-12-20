import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/app/Skeleton';
import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getMyDraft } from '@/lib/data';
import { DraftEditor } from './DraftEditor';

type Props = { params: Promise<{ project: string; doc: string; draft: string }> };

export const metadata: Metadata = { title: 'Your draft · PepperBranch' };

async function loadDraft(params: Props['params']) {
  const { project, doc, draft } = await params;
  const found = await getMyDraft(project, doc, draft);
  if (!found) notFound();
  return { ...found, documentHref: `/projects/${project}/${doc}` };
}

/** Writing in your own draft of a real document. Only you can open it. */
export default function WriteDraftPage({ params }: Props) {
  const loaded = loadDraft(params);
  return (
    <>
      <TopBar
        crumbs={
          <Suspense>
            <DraftCrumbs load={loaded} />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <main className="wide">
            <PageSkeleton />
          </main>
        }
      >
        <Body load={loaded} />
      </Suspense>
    </>
  );
}

async function DraftCrumbs({ load }: { load: ReturnType<typeof loadDraft> }) {
  const { project, document, documentHref } = await load;
  return <Crumbs crumbs={[{ label: project.name, href: `/projects/${project.id}` }, { label: document.title, href: documentHref }, { label: 'Your draft' }]} />;
}

async function Body({ load }: { load: ReturnType<typeof loadDraft> }) {
  const { draft, documentHref } = await load;
  return <DraftEditor draft={draft} documentHref={documentHref} />;
}
