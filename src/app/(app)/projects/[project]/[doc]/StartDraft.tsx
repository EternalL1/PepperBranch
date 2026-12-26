'use client';

import { useId, useRef, useState } from 'react';
import { useBusy } from '@/components/app/BusyScreen';
import { attempt } from '@/lib/attempt';
import { startDraft } from './write/actions';

/**
 * "Start a draft": a pop-up card (like New project) where you name what you'll
 * work on, then you write in your own copy of the main document. A card over
 * the page, so opening it never moves the buttons beside it.
 */
export function StartDraft({ projectId, documentId, primary }: { projectId: string; documentId: string; primary: boolean }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const { busy: starting, run, screen } = useBusy();

  function open() {
    setError('');
    dialog.current?.showModal();
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Say what you’ll work on, in a few words.');
      ref.current?.focus();
      return;
    }
    // The card sits above everything, so it steps aside for the busy screen.
    dialog.current?.close();
    run({ title: 'Starting your draft', steps: ['Making your own copy of the newest version'] }, async () => {
      // On success the action opens the new draft, so this only returns a problem.
      const result = await attempt(() => startDraft(projectId, documentId, name), (message) => ({ message }));
      if (!result) return;
      setError(result.message);
      dialog.current?.showModal();
    });
  }

  return (
    <>
      {screen}
      <button className={`btn${primary ? ' primary' : ' quiet'}`} type="button" disabled={starting} onClick={open}>
        {primary ? 'Start a draft' : 'New draft'}
      </button>
      <dialog ref={dialog} className="sheet-dialog" aria-labelledby={`${id}-title`} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <form onSubmit={submit} noValidate>
          <div>
            <h2 id={`${id}-title`}>Start a draft</h2>
            <p className="lede">Your draft starts as a copy of the main document. Only you can see it.</p>
          </div>
          <div className="field">
            <label htmlFor={`${id}-name`}>What will you work on?</label>
            {/* autoFocus: showModal() focuses it each time the card opens. */}
            <input
              ref={ref}
              id={`${id}-name`}
              type="text"
              maxLength={120}
              placeholder="Write the introduction"
              autoComplete="off"
              autoFocus
              value={name}
              aria-invalid={!!error || undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
            />
            {error && (
              <p className="alert" role="alert" id={`${id}-error`}>
                {error}
              </p>
            )}
          </div>
          <div className="btn-row">
            <button className="btn quiet" type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button className="btn primary" type="submit" disabled={starting}>
              Start
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
