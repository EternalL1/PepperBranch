'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { Check } from '@/components/app/Check';
import { useBusy } from '@/components/app/BusyScreen';
import type { DraftStatus } from '@/lib/data';
import { mergeDraft, sendBackDraft } from '../../write/actions';
import '../../document.css';

export type ReviewProps = {
  ids: { project: string; document: string; draft: string };
  draft: { name: string; status: DraftStatus; reviewNote: string; when: string };
  author: { name: string; colour: string } | undefined;
  /** You own the project, so you decide. */
  owner: boolean;
  changes: number;
  conflicts: number;
  children: React.ReactNode;
};

/** Someone's submitted draft: as the owner, merge it or send it back with a note. Others can read it. */
export function DraftReview({ ids, draft, author, owner, changes, conflicts, children }: ReviewProps) {
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const { busy, run, screen } = useBusy();
  const whyRef = useRef<HTMLTextAreaElement>(null);
  const name = author?.name ?? 'The author';
  const documentHref = `/projects/${ids.project}/${ids.document}`;
  const deciding = owner && draft.status === 'submitted';

  function merge() {
    setError('');
    run({ title: 'Merging into the main document', steps: [`Combining ${name}’s changes with it`] }, async () => {
      const result = await mergeDraft(ids.project, ids.document, ids.draft);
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
      const result = await sendBackDraft(ids.project, ids.document, ids.draft, note);
      if (!result) return;
      setError(result.error);
      whyRef.current?.focus();
    });
  }

  const changed = changes === 1 ? '1 paragraph' : `${changes} paragraphs`;
  const merges = conflicts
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
            {draft.status === 'submitted' ? `submitted this draft ${draft.when.replace(/^Today/, 'today')}. It changes ${changed}. ${merges}` : null}
            {draft.status === 'sent_back' ? 'has this draft back to change it.' : null}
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
            <button className="btn primary" type="button" disabled={busy || conflicts > 0} onClick={merge}>
              {busy ? 'Merging…' : 'Merge into main'}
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
      {draft.status === 'sent_back' && (
        <div className="done" role="status">
          <Check />
          <p>
            <strong>Sent back to {name}.</strong> {draft.reviewNote ? `The note: “${draft.reviewNote}”` : ''}
          </p>
        </div>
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
