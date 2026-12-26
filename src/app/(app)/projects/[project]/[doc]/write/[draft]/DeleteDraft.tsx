'use client';

import { useId, useRef, useState } from 'react';
import { useBusy } from '@/components/app/BusyScreen';
import { attempt } from '@/lib/attempt';
import { deleteDraft } from '../actions';

/**
 * "Delete this draft": a quiet link at the foot of the side column, then a
 * card that says what goes, since it can't be undone. Deleting takes you to
 * the main document.
 */
export function DeleteDraft({ documentHref, draftId, name, versions }: { documentHref: string; draftId: string; name: string; versions: number }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const { busy, run, screen } = useBusy();
  const [, , projectId, documentId] = documentHref.split('/');

  function confirm() {
    // The card sits above everything, so it steps aside for the busy screen.
    dialog.current?.close();
    run({ title: 'Deleting your draft', steps: ['Removing it and its versions'] }, async () => {
      // On success the action opens the main document, so this only returns a problem.
      const result = await attempt(() => deleteDraft(projectId, documentId, draftId), (error) => ({ error }));
      if (!result) return;
      setError(result.error);
      dialog.current?.showModal();
    });
  }

  return (
    <>
      {screen}
      <p className="meta m-0 px-1">
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={() => {
            setError('');
            dialog.current?.showModal();
          }}
        >
          Delete this draft
        </button>
      </p>
      <dialog ref={dialog} className="sheet-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-what`} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            confirm();
          }}
        >
          <div>
            <h2 id={`${id}-title`}>Delete “{name}”?</h2>
            <p className="lede" id={`${id}-what`}>
              {versions
                ? `Its ${versions === 1 ? 'version goes' : `${versions} versions go`} with it. The main document doesn’t change. This can’t be undone.`
                : 'The main document doesn’t change. This can’t be undone.'}
            </p>
          </div>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <div className="btn-row">
            {/* autoFocus: the safe choice is the one Enter presses. */}
            <button className="btn quiet" type="button" autoFocus onClick={() => dialog.current?.close()}>
              Keep it
            </button>
            <button className="btn danger" type="submit" disabled={busy}>
              Delete draft
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
