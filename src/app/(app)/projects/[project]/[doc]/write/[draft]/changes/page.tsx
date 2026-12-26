import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { LoadingCard } from '@/components/app/BusyScreen';

import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getDraftView } from '@/lib/data';
import { colour } from '@/lib/demo';
import { previewMerge } from '@/lib/versioning/review';
import { describe, diffSheets } from '@/lib/xlsx/diff';
import { SheetChanges } from '../../../SheetTables';
import { DocDiff } from '../../../DocDiff';
import { DraftChanges } from './DraftChanges';

type Props = { params: Promise<{ project: string; doc: string; draft: string }> };

export const metadata: Metadata = { title: 'Review your changes · vDocs' };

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
          <main className="wide loading-page">
            <LoadingCard title="Comparing your draft" steps={['Finding what you changed']} />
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
  const { project, document, draft, base, ours, main, files, sheet } = await load;
  const src = (version: string) => `/projects/${project.id}/${document.id}/download?version=${version}`;
  const owner = project.members.find((m) => m.role === 'Owner');
  const common = {
    ids: { project: project.id, document: document.id, draft: draft.id },
    draft,
    action: project.policy === 'anyone' || project.role === 'Owner' ? ('merge' as const) : ('submit' as const),
    reviewer: owner && { name: owner.name, initial: owner.name[0] ?? '?', colour: colour(owner) },
    mainMoved: main.number > base.number,
  };
  if (sheet) {
    const diff = diffSheets(base.content, ours);
    return (
      <DraftChanges {...common} changes={diff.changes} conflicts={0} sheet={{ what: describe(diff.counts), newest: main.number }}>
        <SheetChanges diff={diff} before={`version ${base.number}, where your draft started`} after="your draft" locked={draft.status === 'submitted'} />
      </DraftChanges>
    );
  }
  const preview = previewMerge(base.content, ours, main.content);
  return (
    <DraftChanges {...common} changes={preview.diff.changes} conflicts={preview.conflicts}>
      <DocDiff
        diff={preview.diff}
        before={{ title: 'Before', meta: `Version ${base.number}, where your draft started` }}
        after={{ title: 'Your draft', meta: draft.status === 'merged' ? `${draft.name}, merged ${draft.when.replace(/^Today/, 'today')}` : draft.name }}
        locked={draft.status === 'submitted'}
        files={files ? { before: { src: src(files.before), doc: base.content }, after: { src: src(files.after), doc: ours } } : undefined}
      />
    </DraftChanges>
  );
}
