import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LoadingCard } from '@/components/app/BusyScreen';

import { DocHeader } from '@/components/app/DocHeader';
import { getDraftView } from '@/lib/data';
import { colour } from '@/lib/demo';
import { isSample } from '@/lib/sample';
import { previewMerge } from '@/lib/versioning/review';
import { describe, diffSheets } from '@/lib/xlsx/diff';
import { SheetChanges } from '../../SheetTables';
import { DocDiff } from '../../DocDiff';
import { documentParams, loadDocument } from '../../load';
import { DraftReview } from './DraftReview';
import { OwnerReview } from './OwnerReview';

type Props = { params: Promise<{ project: string; doc: string; draft: string }> };

/** The practice draft waiting for review: Carl's. Real drafts render when asked for. */
export function generateStaticParams() {
  return documentParams().map((p) => ({ ...p, draft: 'carl' }));
}

export const metadata: Metadata = { title: 'Review a draft · vDocs' };

/** A sample (Carl's draft) or a real draft someone submitted. Its author goes to their own view of it. */
async function loadReview(params: Props['params']) {
  const { project, doc, draft } = await params;
  if (isSample(draft)) {
    const found = await loadDocument(params);
    if (draft !== 'carl') notFound();
    return { ...found, view: null };
  }
  const view = await getDraftView(project, doc, draft);
  if (!view) notFound();
  if (view.draft.mine) redirect(`/projects/${project}/${doc}/write/${draft}/changes`);
  return { project: view.project, document: view.document, base: `/projects/${project}/${doc}`, live: true, view };
}

/** As the owner: read a submitted draft, then merge it or send it back with a note (design/owner-review.html). */
export default function DraftReviewPage({ params }: Props) {
  const loaded = loadReview(params);
  return (
    <>
      <DocHeader load={loaded} />
      <Suspense
        fallback={
          <main className="wide loading-page">
            <LoadingCard title="Opening the draft" steps={['Finding what it changes']} />
          </main>
        }
      >
        <Body load={loaded} />
      </Suspense>
    </>
  );
}

async function Body({ load }: { load: ReturnType<typeof loadReview> }) {
  const { base, project, view } = await load;
  if (!view) {
    return (
      <main className="wide">
        <OwnerReview base={base} projectHref={`/projects/${project.id}`} />
      </main>
    );
  }
  const { draft } = view;
  const common = {
    ids: { project: project.id, document: view.document.id, draft: draft.id },
    draft,
    author: draft.author && { name: draft.author.name, colour: colour(draft.author) },
    owner: view.project.role === 'Owner',
  };
  if (view.sheet) {
    const diff = diffSheets(view.base.content, view.ours);
    return (
      <DraftReview {...common} changes={diff.changes} conflicts={0} sheet={{ what: describe(diff.counts), newest: view.main.number, behind: view.main.number > view.base.number }}>
        <SheetChanges diff={diff} before={`version ${view.base.number}, where the draft started`} after={draft.author ? `${draft.author.name}’s draft` : 'the draft'} />
      </DraftReview>
    );
  }
  const preview = previewMerge(view.base.content, view.ours, view.main.content);
  const src = (version: string) => `/projects/${project.id}/${view.document.id}/download?version=${version}`;
  const { files } = view;
  return (
    <DraftReview {...common} changes={preview.diff.changes} conflicts={preview.conflicts}>
      <DocDiff
        diff={preview.diff}
        before={{ title: 'Before', meta: `Version ${view.base.number}, where the draft started` }}
        after={{ title: draft.author ? `${draft.author.name}’s draft` : 'The draft', meta: draft.name }}
        files={files ? { before: { src: src(files.before), doc: view.base.content }, after: { src: src(files.after), doc: view.ours } } : undefined}
      />
    </DraftReview>
  );
}
