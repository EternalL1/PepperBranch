import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrivalToast } from '@/components/app/ArrivalToast';
import { EmptyState } from '@/components/app/EmptyState';
import { ProjectsSkeleton } from '@/components/app/Skeleton';
import { TopBar } from '@/components/app/TopBar';
import { StartTutorial, TutorialInvite } from '@/components/app/Tutorial';
import { listProjects } from '@/lib/data';
import { colour, type Project } from '@/lib/demo';
import { hasSupabase } from '@/lib/supabase/config';
import { EmptyPreview } from './EmptyPreview';
import { NewProject } from './NewProject';
import './projects.css';

export const metadata: Metadata = { title: 'Your projects · vDocs' };

/**
 * Where you land after signing in (design/projects.html): your projects from
 * the database, or the sample projects when Supabase isn't set up.
 */
export default function ProjectsPage() {
  return (
    <>
      <TopBar crumbs={[{ label: 'Projects' }]} />
      <main className="wide">
        <Suspense
          fallback={
            <>
              <Head />
              <ProjectsSkeleton />
            </>
          }
        >
          <Projects />
          <ArrivalToast param="deleted" text="Project deleted" />
        </Suspense>
      </main>
    </>
  );
}

/** The heading, with New project beside it once you have projects (when you have none, it's in the empty card). */
function Head({ newProject = false }: { newProject?: boolean }) {
  return (
    <div className="page-head">
      <div>
        <h1>Your projects</h1>
        <p className="lede">Each project is a group of people and the documents they write together.</p>
      </div>
      {newProject && (
        <div className="actions">
          <NewProject />
        </div>
      )}
    </div>
  );
}

async function Projects() {
  const projects = await listProjects();
  const grid = (
    <ul className="grid-projects">
      {projects.map((p) => (
        <li key={p.id}>
          <ProjectCard project={p} />
        </li>
      ))}
    </ul>
  );
  if (!hasSupabase)
    return (
      <>
        <Head />
        <EmptyPreview>{grid}</EmptyPreview>
      </>
    );
  if (projects.length > 0)
    return (
      <>
        <Head newProject />
        {grid}
        <TutorialInvite />
      </>
    );
  return (
    <>
      <Head />
      <section className="card">
        <EmptyState
        icon="projects"
        title="No projects yet"
        actions={
          <>
            <NewProject />
            <StartTutorial />
          </>
        }
      >
        Start one and invite your group, or open an invite link someone sent you and their project shows up here.
      </EmptyState>
      </section>
    </>
  );
}

function ProjectCard({ project: p }: { project: Project }) {
  const names = p.members.map((m) => m.name).join(', ');
  return (
    <article className="card proj">
      <div className="thumb" aria-hidden="true">
        <div className={`page ${colour(p.thumb)}`}>
          <i className="h" />
          {[0, 1, 2, 3].map((n) => (
            <i key={n} className={[n === p.thumb.mark - 1 && 'mark', n === 3 && 's'].filter(Boolean).join(' ')} />
          ))}
        </div>
      </div>
      <div className="tags">
        <span className="chip">{p.role}</span>
        {p.status && <span className={`chip${p.status.due ? ' due' : ''}`}>{p.status.label}</span>}
      </div>
      <div>
        <h2>
          <Link href={`/projects/${p.id}`}>{p.name}</Link>
        </h2>
        <p>{p.about}</p>
      </div>
      <div className="foot">
        <span className="stack" aria-label={`${p.members.length} members: ${names}`}>
          {p.members.map((m) => (
            <span key={m.name} className={`av ${colour(m)}`}>
              {m.name[0]}
            </span>
          ))}
        </span>
        <span className="meta">
          {p.documents.length} {p.documents.length === 1 ? 'document' : 'documents'} · {p.updated}
        </span>
      </div>
    </article>
  );
}
