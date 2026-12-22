import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LoadingCard } from '@/components/app/BusyScreen';

import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getDraftView } from '@/lib/data';
import { colour } from '@/lib/demo';
import { wordDiff } from '@/lib/versioning/diff';
import { merge } from '@/lib/versioning/merge';
import { blockText } from '@/lib/versioning/types';
import { type ConflictView, SettleConflicts } from './SettleConflicts';

type Props = { params: Promise<{ project: string; doc: string; draft: string }> };

export const metadata: Metadata = { title: 'Settle conflicts · vDocs' };

async function loadConflicts(params: Props['params']) {
  const { project, doc, draft } = await params;
  const view = await getDraftView(project, doc, draft);
  if (!view || !view.draft.mine) notFound();
  const changes = `/projects/${project}/${doc}/write/${draft}/changes`;
  // Only a draft you can still write in can catch up; with nothing to settle, there's nothing to do here.
  if (view.draft.status !== 'open' && view.draft.status !== 'sent_back') redirect(changes);
  const result = merge(view.base.content, view.ours, view.main.content);
  if (!result.conflicts.length) redirect(changes);

  // Each conflict with the heading above it in the merged document, so it can be found.
  let section: string | null = null;
  const conflicts: ConflictView[] = [];
  for (const slot of result.slots) {
    if (slot.kind === 'block') {
      if (slot.block.type === 'heading') section = blockText(slot.block);
      continue;
    }
    const c = slot.conflict;
    const was = c.base ? blockText(c.base) : '';
    const side = (b: typeof c.ours) => (b ? { text: blockText(b), parts: wordDiff(was, blockText(b)) } : null);
    conflicts.push({ id: c.id, key: c.key, section, was, ours: side(c.ours), theirs: side(c.theirs) });
    if ((c.ours ?? c.theirs)?.type === 'heading') section = blockText((c.ours ?? c.theirs)!);
  }
  return { view, conflicts };
}

/** Settle the paragraphs you and the main document both changed (design/conflict.html). Only you can open it. */
export default function SettleConflictsPage({ params }: Props) {
  const loaded = loadConflicts(params);
  return (
    <>
      <TopBar
        crumbs={
          <Suspense>
            <ConflictCrumbs load={loaded} />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <main className="loading-page">
            <LoadingCard title="Opening the conflicts" steps={['Lining up your changes with the main document']} />
          </main>
        }
      >
        <Body load={loaded} />
      </Suspense>
    </>
  );
}

async function ConflictCrumbs({ load }: { load: ReturnType<typeof loadConflicts> }) {
  const { project, document } = (await load).view;
  return <Crumbs crumbs={[{ label: project.name, href: `/projects/${project.id}` }, { label: document.title, href: `/projects/${project.id}/${document.id}` }, { label: 'Conflicts' }]} />;
}

async function Body({ load }: { load: ReturnType<typeof loadConflicts> }) {
  const { view, conflicts } = await load;
  const me = view.draft.author;
  const by = view.main.by;
  // When you made the newest main version too, the main side still needs a colour of its own.
  const mainColour = by && me && by.slot !== me.slot ? colour(by) : me?.slot === 2 ? 'a3' : 'a2';
  return (
    <SettleConflicts
      ids={{ project: view.project.id, document: view.document.id, draft: view.draft.id }}
      conflicts={conflicts}
      you={{ name: me?.name ?? 'You', colour: me ? colour(me) : 'a1' }}
      main={{ by: by?.name ?? 'someone', colour: mainColour, number: view.main.number }}
    />
  );
}
