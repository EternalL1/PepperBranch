'use client';

import Link from 'next/link';
import { useState } from 'react';
import { colour, hasContent, type Project } from '@/lib/demo';
import './project.css';

const TABS = [
  ['docs', 'Documents'],
  ['reviews', 'Reviews'],
  ['members', 'Members'],
  ['settings', 'Settings'],
] as const;
type Tab = (typeof TABS)[number][0];

/**
 * The project's four tabs. Settings only shows to the owner. The merge rule
 * is kept on this page only (demo data); it decides whether Reviews has a
 * queue, as in the mockup.
 */
export function ProjectTabs({ project }: { project: Project }) {
  const [tab, setTab] = useState<Tab>('docs');
  const [policy, setPolicy] = useState(project.policy);
  const owner = project.role === 'Owner';
  const reviews = policy === 'owner' && owner ? project.reviews : [];
  const tabs = TABS.filter(([id]) => id !== 'settings' || owner);

  // Arrow keys move between tabs, as in any tab list.
  function onKeyDown(e: React.KeyboardEvent) {
    const i = tabs.findIndex(([id]) => id === tab);
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length][0];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  return (
    <>
      <nav className="tabs" role="tablist" aria-label="Project" onKeyDown={onKeyDown}>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            id={`tab-${id}`}
            role="tab"
            type="button"
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
          >
            {label}
            {id === 'reviews' && reviews.length > 0 && <span className="count">{reviews.length}</span>}
          </button>
        ))}
      </nav>

      {tab === 'docs' && (
        <section className="card" role="tabpanel" id="panel-docs" aria-labelledby="tab-docs">
          <div className="card-h">
            <h2>Documents</h2>
          </div>
          <ul className="rows">
            {project.documents.map((d) => (
              <li key={d.id} className={d.lastBy ? colour(d.lastBy) : undefined}>
                <div className="grow">
                  {hasContent(project.id, d.id) ? (
                    <Link className="title" href={`/projects/${project.id}/${d.id}`}>
                      {d.title}
                    </Link>
                  ) : (
                    <span className="title">{d.title}</span>
                  )}
                  <span className="meta">{d.lastChange}</span>
                </div>
                <span className="drafts">{d.drafts === 0 ? 'No drafts' : `${d.drafts} open ${d.drafts === 1 ? 'draft' : 'drafts'}`}</span>
                <span className="when">{d.when}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'reviews' && (
        <section className="card" role="tabpanel" id="panel-reviews" aria-labelledby="tab-reviews">
          <div className="card-h">
            <h2>{owner ? 'Waiting for your review' : 'Reviews'}</h2>
          </div>
          {reviews.length > 0 ? (
            <ul className="rows">
              {reviews.map((r) => (
                <li key={r.title} className={colour(r.by)}>
                  <span className="av" aria-hidden="true">
                    {r.by.name[0]}
                  </span>
                  <div className="grow">
                    <span className="title">{r.title}</span>
                    <span className="meta">
                      {r.by.name}, in {r.document}. {r.note}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card-b meta m-0 border-t border-line">
              {owner
                ? 'Reviews are off, so anyone in the project can merge. You can turn them on in Settings.'
                : 'Anyone in this project can merge their own drafts, so there’s nothing to review.'}
            </p>
          )}
        </section>
      )}

      {tab === 'members' && (
        <section className="card" role="tabpanel" id="panel-members" aria-labelledby="tab-members">
          <div className="card-h">
            <h2>Members</h2>
          </div>
          <ul className="rows">
            {project.members.map((m) => (
              <li key={m.name} className={colour(m)}>
                <span className="av" aria-hidden="true">
                  {m.name[0]}
                </span>
                <span className="grow">{m.name}</span>
                <span className="meta">{m.role}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'settings' && owner && (
        <section className="card card-b" role="tabpanel" id="panel-settings" aria-labelledby="tab-settings">
          <fieldset className="policy">
            <legend>Who can merge a draft into the main document?</legend>
            <label>
              <input type="radio" name="policy" value="anyone" checked={policy === 'anyone'} onChange={() => setPolicy('anyone')} />
              <span>
                <strong>Anyone in the project</strong>
                <span>Members merge their own drafts when they are ready.</span>
              </span>
            </label>
            <label>
              <input type="radio" name="policy" value="owner" checked={policy === 'owner'} onChange={() => setPolicy('owner')} />
              <span>
                <strong>Only me, after a review</strong>
                <span>Members submit drafts. You merge them or send them back with a note.</span>
              </span>
            </label>
          </fieldset>
        </section>
      )}
    </>
  );
}
