import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { HeadSkeleton } from '@/components/app/Skeleton';
import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getHistory } from '@/lib/data';
import { surveyHistory } from '@/lib/demo';
import { isSample } from '@/lib/sample';
import { documentParams, loadDocument, type DocParams } from '../load';
import { History } from './History';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'History · PepperBranch' };

const lede = 'Every version, newest first. The dark line is the main document. Each draft branches off in its author’s colour and joins back where it was merged.';

/**
 * Every version of the document as a graph, and what each one changed
 * (design/history.html). The sample's comes from lib/demo; a real
 * document's from the database.
 */
export default function HistoryPage({ params }: DocParams) {
  return (
    <Suspense fallback={<TopBar crumbs={null} />}>
      <Screen params={params} />
    </Suspense>
  );
}

async function Screen({ params }: DocParams) {
  const { project, doc } = await params;
  if (isSample(project)) {
    return (
      <>
        <DocHeader load={loadDocument(params)} current="history" />
        <main className="wide">
          <Head />
          <History entries={surveyHistory} />
        </main>
      </>
    );
  }
  const loaded = getHistory(project, doc);
  return (
    <>
      <TopBar
        crumbs={
          <Suspense>
            <LiveCrumbs load={loaded} />
          </Suspense>
        }
      />
      <main className="wide">
        <Head />
        <Suspense fallback={<HeadSkeleton />}>
          <LiveHistory load={loaded} />
        </Suspense>
      </main>
    </>
  );
}

function Head() {
  return (
    <div className="page-head">
      <div>
        <h1>History</h1>
        <p className="lede">{lede}</p>
      </div>
    </div>
  );
}

async function LiveCrumbs({ load }: { load: ReturnType<typeof getHistory> }) {
  const found = await load;
  if (!found) return null;
  const { project, document } = found;
  return <Crumbs crumbs={[{ label: project.name, href: `/projects/${project.id}` }, { label: document.title, href: `/projects/${project.id}/${document.id}` }, { label: 'History' }]} />;
}

async function LiveHistory({ load }: { load: ReturnType<typeof getHistory> }) {
  const found = await load;
  if (!found) notFound();
  return <History entries={found.entries} live={{ canRestore: found.canRestore }} />;
}
