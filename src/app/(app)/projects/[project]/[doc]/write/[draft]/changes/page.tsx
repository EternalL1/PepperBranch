import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/app/Skeleton';
import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getDraftView } from '@/lib/data';
import { colour } from '@/lib/demo';
import { previewMerge } from '@/lib/versioning/review';
import { DocDiff } from '../../../DocDiff';
import { DraftChanges } from './DraftChanges';

type Props = { params: Promise<{ project: string; doc: string; draft: string }> };

export const metadata: Metadata = { title: 'Review your changes · PepperBranch' };

async function loadChanges(params: Props['params']) {
  const { project, doc, draft } = await params;
  const view = await getDraftView(project, doc, draft);
  if (!view || !view.draft.mine) notFound();
  return view;
}

/** Your draft's changes, and submitting or merging it. Only you can open it. */
export default function DraftChangesPage({ params }: Props) {
  const loaded = loadChanges(params);
  return (
    <>
      <TopBar
        crumbs={
          <Suspense>
            <ChangesCrumbs load={loaded} />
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

async function ChangesCrumbs({ load }: { load: ReturnType<typeof loadChanges> }) {
  const { project, document } = await load;
  return <Crumbs crumbs={[{ label: project.name, href: `/projects/${project.id}` }, { label: document.title, href: `/projects/${project.id}/${document.id}` }, { label: 'Your changes' }]} />;
}

async function Body({ load }: { load: ReturnType<typeof loadChanges> }) {
  const { project, document, draft, base, ours, main } = await load;
  const preview = previewMerge(base.content, ours, main.content);
  const owner = project.members.find((m) => m.role === 'Owner');
  return (
    <DraftChanges
      ids={{ project: project.id, document: document.id, draft: draft.id }}
      draft={draft}
      action={project.policy === 'anyone' || project.role === 'Owner' ? 'merge' : 'submit'}
      reviewer={owner && { name: owner.name, initial: owner.name[0] ?? '?', colour: colour(owner) }}
      changes={preview.diff.changes}
      conflicts={preview.conflicts}
      mainMoved={main.number > base.number}
    >
      <DocDiff
        diff={preview.diff}
        before={{ title: 'Before', meta: `Version ${base.number}, where your draft started` }}
        after={{ title: draft.name, meta: draft.status === 'merged' ? `Merged, ${draft.when.replace(/^Today/, 'today')}` : 'Your draft' }}
        locked={draft.status === 'submitted'}
      />
    </DraftChanges>
  );
}
