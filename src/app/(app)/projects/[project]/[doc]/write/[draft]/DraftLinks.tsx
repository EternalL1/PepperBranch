'use client';

import { useId, useRef, useState } from 'react';
import { useBusy } from '@/components/app/BusyScreen';
import { RenameDialog } from '@/components/app/RenameDialog';
import { attempt } from '@/lib/attempt';
import { deleteDraft, renameDraft } from '../actions';

/**
 * "Rename" and "Delete this draft": quiet links at the foot of the side
 * column. Deleting asks first, since it can't be undone, then takes you to the
 * main document. `onDeleting` hears when it starts, and when it didn't work.
 */
export function DraftLinks({ documentHref, draftId, name, versions, onDeleting }: { documentHref: string; draftId: string; name: string; versions: number; onDeleting?: (deleting: boolean) => void }) {
  const id = useId();
  const rename = useRef<HTMLDialogElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const { busy, run, screen } = useBusy();
  const [, , projectId, documentId] = documentHref.split('/');

  function confirm() {
    // The card sits above everything, so it steps aside for the busy screen.
    dialog.current?.close();
    onDeleting?.(true);
    run({ title: 'Deleting your draft', steps: ['Removing it and its versions'] }, async () => {
      // On success the action opens the main document, so this only returns a problem.
      const result = await attempt(() => deleteDraft(projectId, documentId, draftId), (error) => ({ error }));
      if (!result) return;
      onDeleting?.(false);
      setError(result.error);
      dialog.current?.showModal();
    });
  }

  return (
    <>
      {screen}
      <p className="meta m-0 flex flex-wrap gap-x-4 px-1">
        <button type="button" className="link" onClick={() => rename.current?.showModal()}>
          Rename this draft
        </button>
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
      <RenameDialog dialog={rename} what="draft" name={name} max={120} save={(next) => renameDraft(projectId, documentId, draftId, next)} />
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
