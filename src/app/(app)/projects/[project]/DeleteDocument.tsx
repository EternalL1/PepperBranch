'use client';

import { type RefObject, useId, useState } from 'react';
import { useBusy } from '@/components/app/BusyScreen';
import { toast } from '@/components/app/Toaster';
import { deleteDocument } from '../actions';

/** The card that checks before a document is deleted, since it takes everyone's work on it. Opened from the document's ⋮ menu. */
export function DeleteDocument({ dialog, projectId, documentId, title }: { dialog: RefObject<HTMLDialogElement | null>; projectId: string; documentId: string; title: string }) {
  const id = useId();
  const [error, setError] = useState('');
  const { busy, run, screen } = useBusy();

  function confirm() {
    // The card sits above everything, so it steps aside for the busy screen.
    dialog.current?.close();
    run({ title: `Deleting ${title}`, steps: ['Removing it, its versions and its drafts'] }, async () => {
      const problem = await deleteDocument(projectId, documentId);
      if (!problem) return toast(`Deleted “${title}”`);
      setError(problem);
      dialog.current?.showModal();
    });
  }

  return (
    <>
      {screen}
      <dialog ref={dialog} className="sheet-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-what`} onClose={() => setError('')} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            confirm();
          }}
        >
          <div>
            <h2 id={`${id}-title`} className="[overflow-wrap:anywhere]">
              Delete “{title}”?
            </h2>
            <p className="lede" id={`${id}-what`}>
              Its history goes with it, and so do everyone’s drafts, even private ones you can’t see. This can’t be undone.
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
              Delete document
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
