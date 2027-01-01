'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/app/EmptyState';
import { NewDocumentCard } from '@/components/app/Plus';
import { RenameDialog } from '@/components/app/RenameDialog';
import { Said, SaidMark, useBriefly, useSaid } from '@/components/app/Said';
import { colour, hasContent, type Project } from '@/lib/demo';
import type { DocumentPreview } from '@/lib/data';
import { attempt } from '@/lib/attempt';
import { renameProject, setMergePolicy } from '../actions';
import { DeleteProject } from './DeleteProject';
import { DocCard } from './DocCard';
import { LeaveProject, MakeOwner, NewInvite, RemoveMember } from './People';
import './project.css';

const TABS = [
  ['docs', 'Documents'],
  ['reviews', 'Reviews'],
  ['members', 'Members'],
  ['settings', 'Settings'],
] as const;
type Tab = (typeof TABS)[number][0];

/**
 * The project's four tabs. Reviews and Settings only show to the owner. The merge rule
 * decides whether Reviews has a
 * queue, as in the mockup.
 */
export function ProjectTabs({ project, previews = {} }: { project: Project; previews?: Record<string, DocumentPreview> }) {
  // ?tab=reviews opens a tab directly (the owner's review links back to it).
  const asked = useSearchParams().get('tab');
  const owner = project.role === 'Owner';
  const tabs = TABS.filter(([id]) => owner || (id !== 'reviews' && id !== 'settings'));
  const [tab, setTab] = useState<Tab>(tabs.some(([id]) => id === asked) ? (asked as Tab) : 'docs');
  // Keep the open tab in the address, so Back from a draft and a refresh land on it again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === 'docs') url.searchParams.delete('tab');
    else url.searchParams.set('tab', tab);
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
  }, [tab]);
  const [policy, setPolicyState] = useState(project.policy);
  const [byName, setByName] = useState(false);
  // What just happened, said next to what you used: in the members list, or by the merge rule.
  const [memberNews, sayMembers] = useSaid();
  const [ruleSaved, setRuleSaved] = useSaid<boolean>();
  const [ruleProblem, setRuleProblem] = useSaid();
  const rule = useRef({ saved: project.policy, tries: 0 });
  // Your own projects save the choice; the practice one only changes on this page.
  async function setPolicy(next: Project['policy']) {
    setPolicyState(next);
    if (!project.live) return;
    setRuleSaved(null);
    setRuleProblem(null);
    const mine = ++rule.current.tries;
    let problem = 'That didn’t save. Try again.';
    const saved = await attempt(() => setMergePolicy(project.id, next), (message) => {
      problem = message;
      return false;
    });
    if (saved) rule.current.saved = next;
    // You picked again while this was saving: that one has the last word.
    if (mine !== rule.current.tries) return;
    if (saved) setRuleSaved(true);
    else {
      setPolicyState(rule.current.saved);
      setRuleProblem(problem);
    }
  }
  // Drafts submitted before reviews were turned off still wait for the owner.
  const reviews = project.reviews;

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
        <section className={project.documents.length ? 'docs-panel' : 'card'} role="tabpanel" id="panel-docs" aria-labelledby="tab-docs">
          <div className={project.documents.length ? 'docs-h' : 'card-h'}>
            <h2>Documents</h2>
            {project.documents.length > 1 && (
              <button
                type="button"
                className="sort-btn"
                aria-pressed={byName}
                aria-label={byName ? 'Sorted A to Z. Sort by last changed' : 'Sorted by last changed. Sort A to Z'}
                title={byName ? 'Sort by last changed' : 'Sort A to Z'}
                onClick={() => setByName((v) => !v)}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 10 6.5 3 10 10M4.2 7.6h4.6M3.5 14h6.5l-6.5 7h6.5M17 4v16m0 0-3.5-3.5M17 20l3.5-3.5" />
                </svg>
                <span>{byName ? 'A–Z' : 'Last changed'}</span>
              </button>
            )}
          </div>
          {project.documents.length === 0 ? (
            <EmptyState
              icon="documents"
              title="No documents yet"
              actions={
                <Link className="btn primary" href={`/projects/${project.id}/new`}>
                  New document
                </Link>
              }
            >
              Upload something you’ve written. Everyone in {project.name} can then start their own draft of it.
            </EmptyState>
          ) : (
            <ul className="doc-grid">
              <li>
                <Link className="doc-card new-card" href={`/projects/${project.id}/new`}>
                  <NewDocumentCard />
                </Link>
              </li>
              {(byName ? [...project.documents].sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' })) : project.documents).map((d) => (
                <DocCard
                  key={d.id}
                  doc={d}
                  href={project.live || hasContent(project.id, d.id) ? `/projects/${project.id}/${d.id}` : null}
                  preview={previews[d.id]}
                  members={project.members.length}
                  colourClass={d.lastBy ? colour(d.lastBy) : undefined}
                  ownedIn={project.live && owner ? project.id : undefined}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'reviews' && owner && (
        <section className="card" role="tabpanel" id="panel-reviews" aria-labelledby="tab-reviews">
          <div className="card-h">
            <h2>Waiting for your review</h2>
          </div>
          {reviews.length > 0 ? (
            <ul className="rows">
              {reviews.map((r) => (
                <li key={r.href ?? r.title} className={colour(r.by)}>
                  <span className="av" aria-hidden="true">
                    {r.by.name[0]}
                  </span>
                  <div className="grow">
                    <span className="title">{r.title}</span>
                    <span className="meta">
                      {r.by.name}, in {r.document}. {r.note}
                    </span>
                  </div>
                  {r.href ? (
                    <Link className="btn" href={r.href}>
                      Review draft
                    </Link>
                  ) : (
                    <ReviewLink project={project} documentTitle={r.document} />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon="reviews"
              title="Nothing to review"
              actions={
                policy === 'anyone' ? (
                  <button
                    className="btn"
                    type="button"
                    onClick={() => {
                      setTab('settings');
                      requestAnimationFrame(() => document.getElementById('tab-settings')?.focus());
                    }}
                  >
                    Turn on reviews
                  </button>
                ) : undefined
              }
            >
              {policy === 'anyone'
                ? 'Reviews are off, so anyone in the project can merge their own drafts.'
                : 'When a member submits a draft, it waits here for you to merge or send back.'}
            </EmptyState>
          )}
        </section>
      )}

      {tab === 'members' && (
        <section className="card" role="tabpanel" id="panel-members" aria-labelledby="tab-members">
          <div className="card-h members-h">
            <div>
              <h2>Members</h2>
              <p className="meta">
                <Said>{memberNews}</Said>
                {!memberNews && project.inviteCode && project.inviteUntil && `Invite link works until ${project.inviteUntil}`}
              </p>
            </div>
            {project.inviteCode && (
              <div className="invite">
                {project.live && <NewInvite projectId={project.id} say={sayMembers} />}
                <CopyInvite code={project.inviteCode} />
              </div>
            )}
          </div>
          <ul className="rows">
            {project.members.map((m) => (
              <li key={m.id ?? m.name} className={`member ${colour(m)}`}>
                <span className="av" aria-hidden="true">
                  {m.name[0]}
                </span>
                <span className="grow">
                  {m.name}
                  <span className="meta">{m.role}</span>
                </span>
                {project.live && owner && m.id && m.role !== 'Owner' && (
                  <span className="member-acts">
                    <MakeOwner projectId={project.id} userId={m.id} name={m.name} say={sayMembers} />
                    <RemoveMember projectId={project.id} userId={m.id} name={m.name} say={sayMembers} />
                  </span>
                )}
              </li>
            ))}
          </ul>
          {project.live && !owner && <LeaveProject project={project} />}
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
              {ruleSaved && policy === 'anyone' && <RuleSaved />}
            </label>
            <label>
              <input type="radio" name="policy" value="owner" checked={policy === 'owner'} onChange={() => setPolicy('owner')} />
              <span>
                <strong>Only me, after a review</strong>
                <span>Members submit drafts. You merge them or send them back with a note.</span>
              </span>
              {ruleSaved && policy === 'owner' && <RuleSaved />}
            </label>
            <span className="sr-only" role="status">
              {ruleSaved && 'Saved'}
            </span>
            {ruleProblem && (
              <p className="alert" role="alert">
                {ruleProblem}
              </p>
            )}
          </fieldset>
          {project.live && <RenameProject project={project} />}
          {project.live && <DeleteProject project={project} />}
        </section>
      )}
    </>
  );
}

/** On the merge rule you picked. Said aloud below the choices, so it isn't part of the choice's name. */
function RuleSaved() {
  return (
    <span className="ml-auto self-center" aria-hidden="true">
      <SaidMark>Saved</SaidMark>
    </span>
  );
}

/** Settings → Rename. */
function RenameProject({ project }: { project: Project }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="setting">
      <div>
        <strong>Project name</strong>
        <p className="meta [overflow-wrap:anywhere]">{project.name}</p>
      </div>
      <button className="btn" type="button" onClick={() => dialog.current?.showModal()}>
        Rename
      </button>
      <RenameDialog dialog={dialog} what="project" name={project.name} max={120} save={(name) => renameProject(project.id, name)} />
    </div>
  );
}

/** The owner's review of a submitted draft. For the practice thesis: Carl's. */
function ReviewLink({ project, documentTitle }: { project: Project; documentTitle: string }) {
  const doc = project.documents.find((d) => d.title === documentTitle);
  if (!doc || !hasContent(project.id, doc.id)) return null;
  return (
    <Link className="btn" href={`/projects/${project.id}/${doc.id}/drafts/carl`}>
      Review draft
    </Link>
  );
}

/** Copies the project's invite link; the label says "Copied" for a moment, and screen readers hear it. */
function CopyInvite({ code }: { code: string }) {
  const router = useRouter();
  const [copied, showCopied] = useBriefly();
  return (
    <button
      className="btn small"
      type="button"
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(`${location.origin}/join/${code}`);
          showCopied();
        } catch {
          // No clipboard (an old browser, or permission refused): open the link so it can be copied from the address bar.
          router.push(`/join/${code}`);
        }
      }}
    >
      {copied ? 'Copied' : 'Copy invite link'}
    </button>
  );
}
