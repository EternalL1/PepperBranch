import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/app/Skeleton';
import { Crumbs, TopBar } from '@/components/app/TopBar';
import { getDocumentPreviews, listProjectWaiting, getProject } from '@/lib/data';
import { listProjects as sampleProjects } from '@/lib/demo';
import { ProjectTabs } from './ProjectTabs';

type Props = { params: Promise<{ project: string }> };

// The sample projects are prerendered; your own are read for each visit.
export function generateStaticParams() {
  return sampleProjects().map((p) => ({ project: p.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getProject((await params).project, { invite: false });
  return { title: project ? `${project.name} · vDocs` : 'vDocs' };
}

async function load(params: Props['params']) {
  const project = await getProject((await params).project);
  if (!project) notFound();
  return project;
}

/**
 * One project (design/project.html): its documents, reviews, members and
 * settings. Only the parts that depend on the address read it, inside
 * <Suspense>, so the bar and page frame show at once on every navigation.
 */
export default function ProjectPage({ params }: Props) {
  return (
    <>
      <TopBar
        crumbs={
          <Suspense>
            <ProjectCrumbs params={params} />
          </Suspense>
        }
      />
      <main className="wide">
        <Suspense fallback={<PageSkeleton />}>
          <ProjectBody params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function ProjectCrumbs({ params }: Props) {
  const project = await load(params);
  return <Crumbs crumbs={[{ label: 'Projects', href: '/projects' }, { label: project.name }]} />;
}

async function ProjectBody({ params }: Props) {
  const [loaded, previews] = await Promise.all([load(params), params.then((p) => getDocumentPreviews(p.project))]);
  // Drafts waiting for review across the project's documents fill the Reviews tab.
  const reviews = await listProjectWaiting(loaded);
  const project = loaded.live ? { ...loaded, reviews } : loaded;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{project.name}</h1>
          <p className="lede">{project.about}</p>
        </div>
        <div className="actions">
          <Link className="btn primary" href={`/projects/${project.id}/new`}>
            New document
          </Link>
        </div>
      </div>
      <ProjectTabs project={project} previews={previews} />
    </>
  );
}
