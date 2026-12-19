import type { Metadata } from 'next';
import Link from 'next/link';
import { TopBar } from '@/components/app/TopBar';
import { colour, listProjects, type Project } from '@/lib/demo';
import { EmptyPreview } from './EmptyPreview';
import './projects.css';

export const metadata: Metadata = { title: 'Your projects · PepperBranch' };

/** Where you land after signing in (design/projects.html). Sample projects until the database arrives. */
export default function ProjectsPage() {
  const projects = listProjects();
  return (
    <>
      <TopBar crumbs={[{ label: 'Projects' }]} />
      <main className="wide">
        <div className="page-head">
          <div>
            <h1>Your projects</h1>
            <p className="lede">Each project is a group of people and the documents they write together.</p>
          </div>
        </div>
        <EmptyPreview>
          <ul className="grid-projects">
            {projects.map((p) => (
              <li key={p.id}>
                <ProjectCard project={p} />
              </li>
            ))}
          </ul>
        </EmptyPreview>
      </main>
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
