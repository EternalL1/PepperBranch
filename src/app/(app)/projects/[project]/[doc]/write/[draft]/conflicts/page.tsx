import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LoadingCard } from '@/components/app/BusyScreen';

import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getDraftView, getMainSteps } from '@/lib/data';
import { colour, type Person } from '@/lib/demo';
import { wordDiff } from '@/lib/versioning/diff';
import { merge } from '@/lib/versioning/merge';
import { lastChange } from '@/lib/versioning/review';
import { type Block, blockText } from '@/lib/versioning/types';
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
  // Spreadsheets aren't merged row by row yet.
  if (view.sheet) redirect(changes);
  const result = merge(view.base.content, view.ours, view.main.content);
  if (!result.conflicts.length) redirect(changes);

  const steps = await getMainSteps(view);
  const me = view.draft.author;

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
    const side = (b: Block | undefined) => (b ? { text: blockText(b), parts: wordDiff(was, blockText(b)), runs: b.runs, style: b.level ? `Heading ${b.level}` : 'Plain paragraph' } : null);
    const { ours, theirs } = c;
    const sameWords = !!ours && !!theirs && blockText(ours) === blockText(theirs);
    const step = lastChange(steps, c.id);
    conflicts.push({
      id: c.id,
      key: c.key,
      section,
      was,
      ours: side(ours),
      theirs: side(theirs),
      differs: !sameWords ? 'words' : ours.image !== theirs.image ? 'picture' : 'formatting',
      // Typed text can't hold a table, a picture or an equation on its own line, so those are one side or the other.
      whole: [ours, theirs].some((b) => b && (b.image || /^\[(Table( of contents)?|Equation)\]/.test(blockText(b)))),
      by: { name: step?.by?.name ?? 'someone', number: step?.number ?? view.main.number, colour: mainColour(step?.by, me) },
    });
    if ((c.ours ?? c.theirs)?.type === 'heading') section = blockText((c.ours ?? c.theirs)!);
  }
  return { view, conflicts };
}

/** The main side's colour: whoever made the change, or another one if that was you, so the sides still differ. */
function mainColour(by: Person | undefined, me: Person | undefined) {
  return by && by.slot !== me?.slot ? colour(by) : me?.slot === 2 ? 'a3' : 'a2';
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
  return (
    <SettleConflicts
      ids={{ project: view.project.id, document: view.document.id, draft: view.draft.id }}
      conflicts={conflicts}
      you={{ name: me?.name ?? 'You', colour: me ? colour(me) : 'a1' }}
      main={{ colour: mainColour(view.main.by, me), number: view.main.number }}
    />
  );
}
