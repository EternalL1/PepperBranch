'use client';

import { MergeLabel } from '@/components/app/MergeLabel';
import Link from 'next/link';
import { useState } from 'react';
import { Check } from '@/components/app/Check';
import { useBusy } from '@/components/app/BusyScreen';
import type { DraftStatus } from '@/lib/data';
import { attempt } from '@/lib/attempt';
import { mergeDraft, submitDraft, withdrawDraft } from '../../actions';
import '../../../document.css';

export type ChangesProps = {
  ids: { project: string; document: string; draft: string };
  draft: { name: string; status: DraftStatus; reviewNote: string };
  /** Merge it yourself, or submit it for the owner's review. */
  action: 'merge' | 'submit';
  reviewer: { name: string; initial: string; colour: string } | undefined;
  changes: number;
  conflicts: number;
  /** Someone merged into the main document since this draft started. */
  mainMoved: boolean;
  /** A spreadsheet: what changed in words, and the main document's newest version. */
  sheet?: { what: string; newest: number };
  children: React.ReactNode;
};

/** Your draft's changes before it goes into the main document, and where it stands in review. */
export function DraftChanges({ ids, draft, action, reviewer, changes, conflicts, mainMoved, sheet, children }: ChangesProps) {
  const [error, setError] = useState('');
  const { busy, run: show, screen } = useBusy();
  const editHref = `/projects/${ids.project}/${ids.document}/write/${ids.draft}`;
  const documentHref = `/projects/${ids.project}/${ids.document}`;
  const writing = draft.status === 'open' || draft.status === 'sent_back';
  const who = reviewer?.name ?? 'The owner';
  // Two people's edits to a spreadsheet aren't combined yet, so a draft of an older version can't go in.
  const behind = !!sheet && mainMoved;

  function run(act: typeof submitDraft) {
    setError('');
    const what =
      act === mergeDraft
        ? { title: 'Merging into the main document', steps: ['Combining your changes with it'] }
        : act === withdrawDraft
          ? { title: 'Withdrawing your draft', steps: ['Taking it out of review'] }
          : { title: draft.status === 'sent_back' ? 'Resubmitting for review' : 'Submitting for review', steps: [`Sending your draft to ${who}`] };
    show(what, async () => {
      // On success the action moves to the next page, so this only returns a problem.
      const result = await attempt(() => act(ids.project, ids.document, ids.draft), (error) => ({ error }));
      if (result) setError(result.error);
    });
  }

  const summary =
    changes === 0
      ? `You haven’t changed anything yet${sheet ? '' : ', so both versions are the same'}.`
      : sheet
        ? `Your changes: ${sheet.what}.`
      : `You changed ${changes === 1 ? '1 paragraph' : `${changes} paragraphs`}. ${
          conflicts
            ? `${conflicts === 1 ? '1 of them conflicts' : `${conflicts} of them conflict`} with changes merged since you started.`
            : mainMoved
              ? 'Others merged changes since you started; yours merge with them without conflicts.'
              : 'It doesn’t conflict with the main document.'
        }`;

  return (
    <main className="wide" inert={busy}>
      {screen}
      <div className="page-head">
        <div>
          <h1>{draft.status === 'merged' ? draft.name : 'Review your changes'}</h1>
          <p className="lede">{draft.status === 'merged' ? 'This draft is part of the main document now.' : summary}</p>
        </div>
        <div className="actions">
          {writing && (
            <>
              <Link className="btn" href={editHref}>
                {sheet ? 'Keep editing' : 'Keep writing'}
              </Link>
              {behind ? (
                <Link className="btn primary" href={documentHref}>
                  Open version {sheet.newest}
                </Link>
              ) : conflicts > 0 ? (
                <Link className="btn primary" href={`${editHref}/conflicts`}>
                  Settle conflicts
                </Link>
              ) : (
                <button className="btn primary" type="button" disabled={busy || changes === 0} onClick={() => run(action === 'merge' ? mergeDraft : submitDraft)}>
                  {busy ? (action === 'merge' ? 'Merging…' : 'Submitting…') : action === 'merge' ? <MergeLabel /> : draft.status === 'sent_back' ? 'Resubmit for review' : 'Submit for review'}
                </button>
              )}
            </>
          )}
          {draft.status === 'submitted' && (
            <button className="btn" type="button" disabled={busy} onClick={() => run(withdrawDraft)}>
              {busy ? 'Withdrawing…' : 'Withdraw'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="alert review-note" role="alert">
          {error}
        </p>
      )}

      {writing && behind && (
        <section className="notice">
          <div>
            <h2>Someone merged version {sheet.newest} after you started</h2>
            <p>vDocs can’t combine two people’s spreadsheet edits yet, and merging this draft would undo theirs. Start a new draft from version {sheet.newest} and make your changes there. They’re all listed below.</p>
          </div>
        </section>
      )}
      {writing && conflicts > 0 && (
        <section className="notice">
          <div>
            <h2>Settle the conflicts first</h2>
            <p>The main document changed the same paragraphs since you started. Choose what each should say; your draft then catches up with the newest version.</p>
          </div>
        </section>
      )}
      {draft.status === 'sent_back' && (
        <section className={`notice ${reviewer?.colour ?? ''}`}>
          <span className="av" aria-hidden="true">
            {reviewer?.initial ?? '?'}
          </span>
          <div>
            <h2>{who} sent this back</h2>
            <p className="doc whitespace-pre-line text-[17px] text-ink">“{draft.reviewNote}”</p>
          </div>
        </section>
      )}
      {writing && !behind && action === 'submit' && conflicts === 0 && draft.status === 'open' && (
        <section className={`notice ${reviewer?.colour ?? ''}`}>
          <span className="av" aria-hidden="true">
            {reviewer?.initial ?? '?'}
          </span>
          <div>
            <h2>{who} reviews changes in this project</h2>
            <p>When you submit, {who} can merge your draft or send it back with a note.</p>
          </div>
        </section>
      )}
      {draft.status === 'submitted' && (
        <section className="notice" role="status">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="mt-0.5 flex-none">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <div>
            <h2>Waiting for {reviewer?.name ?? 'the owner'}’s review</h2>
            <p>Your draft is locked so {who} reads exactly what will be merged. Withdraw it if you want to keep {sheet ? 'editing' : 'writing'}.</p>
          </div>
        </section>
      )}
      {draft.status === 'merged' && (
        <div className="done" role="status">
          <Check />
          <p>
            <strong>Merged into the main document.</strong> To change it again, start a new draft from the newest version.
          </p>
          <Link href={documentHref}>Open the main document</Link>
        </div>
      )}

      {children}
      <p className="phone-only">
        <Link href={documentHref}>Back to the main document</Link>
      </p>
    </main>
  );
}
