'use client';

import { MergeLabel } from '@/components/app/MergeLabel';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Check } from '@/components/app/Check';
import { useBusy } from '@/components/app/BusyScreen';
import type { DraftStatus } from '@/lib/data';
import { attempt } from '@/lib/attempt';
import { mergeDraft, sendBackDraft } from '../../write/actions';
import '../../document.css';

export type ReviewProps = {
  ids: { project: string; document: string; draft: string };
  draft: { name: string; status: DraftStatus; when: string; version: string | null };
  author: { name: string; colour: string } | undefined;
  /** You own the project, so you decide. */
  owner: boolean;
  changes: number;
  conflicts: number;
  /** A spreadsheet: what changed in words, and whether a newer version than the one it started from was merged since. */
  sheet?: { what: string; newest: number; behind: boolean };
  children: React.ReactNode;
};

/** Someone's submitted draft: as the owner, merge it or send it back with a note. Others can read it. */
export function DraftReview({ ids, draft, author, owner, changes, conflicts, sheet, children }: ReviewProps) {
  const behind = !!sheet?.behind;
  const [writing, setWriting] = useState(false);
  // With conflicts there's only one thing to ask for, so the note starts with it.
  const [note, setNote] = useState(behind ? `Version ${sheet.newest} was merged after you started. Please make these changes in a new draft of it, then submit that.` : conflicts ? `Please settle the ${conflicts === 1 ? 'paragraph that conflicts' : 'paragraphs that conflict'} with the main document, then resubmit.` : '');
  const [error, setError] = useState('');
  const { busy, run, screen } = useBusy();
  const whyRef = useRef<HTMLTextAreaElement>(null);
  const name = author?.name ?? 'The author';
  const documentHref = `/projects/${ids.project}/${ids.document}`;
  const deciding = owner && draft.status === 'submitted';

  function merge() {
    setError('');
    run({ title: 'Merging into the main document', steps: [`Combining ${name}’s changes with it`] }, async () => {
      const result = await attempt(() => mergeDraft(ids.project, ids.document, ids.draft, draft.version ?? undefined), (error) => ({ error }));
      if (result) setError(result.error);
    });
  }

  function send() {
    if (!note.trim()) {
      setError(`Tell ${name} what to change first.`);
      whyRef.current?.focus();
      return;
    }
    setError('');
    run({ title: `Sending it back to ${name}`, steps: ['Saving your note'] }, async () => {
      const result = await attempt(() => sendBackDraft(ids.project, ids.document, ids.draft, note, draft.version), (error) => ({ error }));
      if (!result) return;
      setError(result.error);
      whyRef.current?.focus();
    });
  }

  const changed = sheet ? sheet.what : changes === 1 ? '1 paragraph' : `${changes} paragraphs`;
  const merges = behind
    ? `It started from an older version than ${sheet.newest}, the newest.`
    : sheet
    ? ''
    : conflicts
    ? `${conflicts === 1 ? '1 paragraph conflicts' : `${conflicts} paragraphs conflict`} with the main document.`
    : 'It merges without conflicts.';

  return (
    <main className="wide" inert={busy}>
      {screen}
      <div className="page-head">
        <div>
          <h1>{draft.name}</h1>
          <p className="lede">
            <span className={`chip by ${author?.colour ?? ''}`}>{name}</span>{' '}
            {draft.status === 'submitted' ? `submitted this draft ${draft.when.replace(/^Today/, 'today')}. ${sheet ? 'Changes:' : 'It changes'} ${changed}. ${merges}` : null}
            {draft.status === 'merged' ? 'wrote this draft. It’s merged into the main document.' : null}
          </p>
        </div>
        {deciding && !writing && (
          <div className="actions">
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => {
                setWriting(true);
                setError('');
                requestAnimationFrame(() => whyRef.current?.focus());
              }}
            >
              Send back
            </button>
            <button className="btn primary" type="button" disabled={busy || conflicts > 0 || behind} onClick={merge}>
              {busy ? 'Merging…' : <MergeLabel />}
            </button>
          </div>
        )}
      </div>

      {deciding && writing && (
        <section className="card card-b field review-note">
          <label htmlFor="why">What should {name} change?</label>
          <textarea
            ref={whyRef}
            id="why"
            rows={3}
            maxLength={500}
            placeholder="Please say how many of the groups lost work, then resubmit."
            value={note}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? 'why-error' : undefined}
            onChange={(e) => {
              setNote(e.target.value);
              setError('');
            }}
          />
          {error && (
            <p className="alert" id="why-error" role="alert">
              {error}
            </p>
          )}
          <div className="btn-row">
            <button className="btn primary" type="button" disabled={busy} onClick={send}>
              {busy ? 'Sending…' : `Send back to ${name}`}
            </button>
            <button className="btn quiet" type="button" onClick={() => setWriting(false)}>
              Cancel
            </button>
          </div>
        </section>
      )}
      {error && !writing && (
        <p className="alert review-note" role="alert">
          {error}
        </p>
      )}

      {deciding && behind && (
        <section className="notice">
          <div>
            <h2>This draft can’t be merged</h2>
            <p>Version {sheet.newest} was merged after {name} started, and vDocs can’t combine two people’s spreadsheet edits yet. Send it back so {name} can make the changes in a new draft.</p>
          </div>
        </section>
      )}
      {deciding && conflicts > 0 && (
        <section className="notice">
          <div>
            <h2>This draft can’t be merged yet</h2>
            <p>The main document changed the same paragraphs since {name} started. Send it back so {name} can settle them.</p>
          </div>
        </section>
      )}
      {!owner && draft.status === 'submitted' && (
        <section className="notice" role="status">
          <div>
            <h2>Waiting for the owner’s review</h2>
            <p>The project owner merges this draft or sends it back to {name}.</p>
          </div>
        </section>
      )}
      {draft.status === 'merged' && (
        <div className="done" role="status">
          <Check />
          <p>
            <strong>Merged into the main document.</strong> It’s part of the newest version.
          </p>
          <Link href={documentHref}>Open the main document</Link>
        </div>
      )}

      {children}
      <p>
        <Link href={documentHref}>Back to the main document</Link>
      </p>
    </main>
  );
}
