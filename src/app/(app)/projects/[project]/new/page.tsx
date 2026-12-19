import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/app/Skeleton';
import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getProject, listProjects } from '@/lib/demo';
import { NewDocumentForm } from './NewDocumentForm';

type Props = { params: Promise<{ project: string }> };

export function generateStaticParams() {
  return listProjects().map((p) => ({ project: p.id }));
}

export const metadata: Metadata = { title: 'New document · PepperBranch' };

async function load(params: Props['params']) {
  const project = getProject((await params).project);
  if (!project) notFound();
  return project;
}

/** Start a document blank or from a file (design/new-document.html). */
export default function NewDocumentPage({ params }: Props) {
  return (
    <>
      <TopBar
        crumbs={
          <Suspense>
            <NewCrumbs params={params} />
          </Suspense>
        }
      />
      <main>
        <Suspense fallback={<PageSkeleton />}>
          <NewBody params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function NewCrumbs({ params }: Props) {
  const project = await load(params);
  return <Crumbs crumbs={[{ label: project.name, href: `/projects/${project.id}` }, { label: 'New document' }]} />;
}

async function NewBody({ params }: Props) {
  const project = await load(params);
  return (
    <>
      <div>
        <h1>New document</h1>
        <p className="lede">Everyone in {project.name} can read it and start their own draft.</p>
      </div>
      <NewDocumentForm project={{ id: project.id, name: project.name }} />
    </>
  );
}
