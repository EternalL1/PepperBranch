import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LoadingCard } from '@/components/app/BusyScreen';
import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getMyDraft } from '@/lib/data';
import { getGoogleAccount, hasGoogle } from '@/lib/google';
import { createClient } from '@/lib/supabase/server';
import { BlockView } from '../../MainDocument';
import { SheetTables } from '../../SheetTables';
import { WordPages } from '../../WordPages';
import { DraftEditor } from './DraftEditor';
import { DraftUpload } from './DraftUpload';

type Props = { params: Promise<{ project: string; doc: string; draft: string }> };

export const metadata: Metadata = { title: 'Your draft · vDocs' };

async function loadDraft(params: Props['params']) {
  const { project, doc, draft } = await params;
  const found = await getMyDraft(project, doc, draft);
  if (!found) notFound();
  // Waiting for review or merged: it can't be written in, so show where it stands.
  if (found.draft.status === 'submitted' || found.draft.status === 'merged') redirect(`/projects/${project}/${doc}/write/${draft}/changes`);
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
          <main className="wide loading-page">
            <LoadingCard title="Opening your draft" steps={['Getting its newest version']} />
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
  const { project, document, draft, documentHref } = await load;
  // A Word or Excel file is edited in its own app or Google's and uploaded back, not written here.
  if (draft.file) {
    const google = hasGoogle ? { account: await getGoogleAccount(await createClient()) } : null;
    return (
      <DraftUpload ids={{ project: project.id, document: document.id }} draft={{ ...draft, content: [] }} documentHref={documentHref} google={google} extras={draft.content[0]?.extras}>
        {draft.file.kind === 'sheet' ? (
          <SheetTables doc={draft.content} label={`${draft.name}, your draft`} />
        ) : (
        /* Its real pages, like the main document's; the plain text if they can't be drawn. */
        <WordPages
          src={`${documentHref}/download?version=${draft.file.download}`}
          label={`${draft.name}, your draft`}
          fallback={
            <article className="sheet" aria-label={`${draft.name}, your draft`}>
              <p className="doc-title">{document.title}</p>
              {draft.content.map((b) => (
                <BlockView key={b.id} block={b} />
              ))}
            </article>
          }
        />
        )}
      </DraftUpload>
    );
  }
  return <DraftEditor draft={draft} documentHref={documentHref} />;
}
