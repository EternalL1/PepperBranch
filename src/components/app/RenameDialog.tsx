'use client';

import { type RefObject, useId, useState } from 'react';
import { attempt } from '@/lib/attempt';

/** The card for a new name. `save` returns what went wrong, to show here, or null. */
export function RenameDialog({
  dialog,
  what,
  name,
  max,
  save,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  /** What's renamed: "project". */
  what: string;
  name: string;
  max: number;
  save: (name: string) => Promise<string | null>;
}) {
  const id = useId();
  // Null until you type, so it always starts from the name as it is now.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [renamed, setRenamed] = useState('');
  const next = (typed ?? name).trim();

  async function rename() {
    if (!next) return setError('Give it a name.');
    if (next !== name) {
      setSaving(true);
      const problem = await attempt(() => save(next), (message) => message);
      setSaving(false);
      if (problem) return setError(problem);
      setRenamed(`Renamed to “${next}”`);
    }
    dialog.current?.close();
  }

  return (
    <>
      {/* You see the new name on the page; a screen reader needs to be told. */}
      <span className="sr-only" role="status">
        {renamed}
      </span>
      <dialog
        ref={dialog}
        className="sheet-dialog"
        aria-labelledby={`${id}-title`}
        onClose={() => {
          setTyped(null);
          setError('');
        }}
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void rename();
          }}
        >
          <h2 id={`${id}-title`}>Rename this {what}</h2>
          <div className="field">
            <label htmlFor={`${id}-name`}>Name</label>
            <input
              id={`${id}-name`}
              value={typed ?? name}
              maxLength={max}
              autoFocus
              autoComplete="off"
              aria-invalid={!!error || undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                setTyped(e.target.value);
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
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Rename'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
