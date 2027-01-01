import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { HeadSkeleton } from '@/components/app/Skeleton';
import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getHistory } from '@/lib/data';
import { practiceHistory } from '@/lib/demo';
import { isSample } from '@/lib/sample';
import { documentParams, loadDocument, type DocParams } from '../load';
import { History } from './History';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'History · vDocs' };

const lede = 'Every version, newest first. Open one to see it before and after. The dark line is the main document; drafts join it where they were merged.';

type HistoryProps = DocParams & { searchParams: Promise<{ show?: string | string[] }> };

/** Versions shown at first, and added each time you ask for older ones. */
const STEP = 20;
const MOST = 300;
const pageSize = (show: unknown) => Math.min(MOST, Math.max(STEP, Math.floor(Number(show)) || STEP));

/**
 * Every version of the document as a graph, and what each one changed
 * (design/history.html). The sample's comes from lib/demo; a real
 * document's from the database.
 */
export default function HistoryPage({ params, searchParams }: HistoryProps) {
  return (
    <Suspense fallback={<TopBar crumbs={null} />}>
      <Screen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ params, searchParams }: HistoryProps) {
  const { project, doc } = await params;
  if (isSample(project)) {
    return (
      <>
        <DocHeader load={loadDocument(params)} current="history" />
        <main className="wide">
          <Head />
          <History entries={practiceHistory} />
        </main>
      </>
    );
  }
  const show = pageSize((await searchParams).show);
  const loaded = getHistory(project, doc, show);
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
          <LiveHistory load={loaded} show={show} />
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

async function LiveHistory({ load, show }: { load: ReturnType<typeof getHistory>; show: number }) {
  const found = await load;
  if (!found) notFound();
  return (
    <>
      <History entries={found.entries} live={{ project: found.project.id, document: found.document.id, canRestore: found.canRestore }} />
      {found.more && show < MOST && (
        <Link className="btn self-center" href={`?show=${show + STEP}`} replace scroll={false} prefetch={false}>
          Show older versions
        </Link>
      )}
    </>
  );
}
