'use client';

import { type ReactNode, type RefObject, useId, useState } from 'react';
import { type Busy, useBusy } from './BusyScreen';

/** Names match if they read the same: phones capitalise, and type curly apostrophes. */
const plain = (name: string) => name.trim().replace(/\s+/g, ' ').replace(/[‘’]/g, "'").toLowerCase();

/**
 * The card that checks before something is deleted, or someone removed, for good. `remove` returns
 * what went wrong, to show here, or null.
 */
export function ConfirmDelete({
  dialog,
  name,
  title = `Delete “${name}”?`,
  keep = 'Keep it',
  button,
  busy: what,
  remove,
  typeName = false,
  children,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  name: string;
  title?: string;
  /** The other button, which changes nothing. */
  keep?: string;
  /** The red button: "Delete document". */
  button: string;
  busy: Busy;
  remove: () => Promise<string | null>;
  /** Ask for the name first, for something a whole group would lose. */
  typeName?: boolean;
  /** What goes with it. */
  children: ReactNode;
}) {
  const id = useId();
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const { busy, run, screen } = useBusy();

  function confirm() {
    // The card sits above everything, so it steps aside for the busy screen.
    dialog.current?.close();
    run(what, async () => {
      const problem = await remove();
      if (!problem) return;
      setError(problem);
      dialog.current?.showModal();
    });
  }

  return (
    <>
      {screen}
      <dialog ref={dialog} className="sheet-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-what`} onClose={() => {
          setError('');
          setTyped('');
        }} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            confirm();
          }}
        >
          <div>
            <h2 id={`${id}-title`} className="[overflow-wrap:anywhere]">
              {title}
            </h2>
            <p className="lede" id={`${id}-what`}>
              {children}
            </p>
          </div>
          {typeName && (
            <div className="field">
              <label htmlFor={`${id}-name`}>Type “{name}” to delete it</label>
              <input id={`${id}-name`} value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} />
            </div>
          )}
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <div className="btn-row">
            {/* autoFocus: the safe choice is the one Enter presses. With a name to type, Enter does nothing until it matches. */}
            <button className="btn quiet" type="button" autoFocus={!typeName} onClick={() => dialog.current?.close()}>
              {keep}
            </button>
            <button className="btn danger" type="submit" disabled={busy || (typeName && plain(typed) !== plain(name))}>
              {button}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
