'use client';

import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { NewProjectCard } from '@/components/app/Plus';
import { attempt } from '@/lib/attempt';
import { createProject, type NewProjectState } from './actions';

/**
 * "New project" and its sheet (design/projects.html): a name, an optional line about it, then you land on the project.
 * A button, or the first card among your projects.
 */
export function NewProject({ card = false }: { card?: boolean }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const [state, send, sending] = useActionState(
    (previous: NewProjectState, form: FormData): Promise<NewProjectState> =>
      attempt(
        () => createProject(previous, form),
        (message) => ({ status: 'failed', message, name: String(form.get('name') ?? ''), about: String(form.get('about') ?? '') }),
      ),
    { status: 'idle' } as NewProjectState,
  );
  // The form empties itself after each try; a failed one keeps what you typed.
  const typed = state.status === 'failed' ? state : undefined;
  const [editedAfter, setEditedAfter] = useState<NewProjectState | null>(null);
  const invalid = state.status === 'invalid' && editedAfter !== state;

  useEffect(() => {
    if (state.status === 'invalid') name.current?.focus();
  }, [state]);

  return (
    <>
      <button className={card ? 'card proj new-card' : 'btn primary'} type="button" onClick={() => dialog.current?.showModal()}>
        {card ? <NewProjectCard /> : 'New project'}
      </button>
      <dialog ref={dialog} className="sheet-dialog" aria-labelledby={`${id}-title`} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <form action={send} noValidate>
          <div>
            <h2 id={`${id}-title`}>New project</h2>
            <p className="lede">You’ll be the owner. You can invite people as soon as it’s made.</p>
          </div>
          <div className="field">
            <label htmlFor={`${id}-name`}>Project name</label>
            <input
              ref={name}
              id={`${id}-name`}
              name="name"
              type="text"
              defaultValue={typed?.name}
              placeholder="Thesis Group 3"
              autoComplete="off"
              maxLength={120}
              onInput={() => setEditedAfter(state)}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? `${id}-error` : undefined}
            />
            {invalid && (
              <p className="alert" id={`${id}-error`} role="alert">
                Give the project a name.
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${id}-about`}>
              What is it for? <span className="meta font-normal">Optional</span>
            </label>
            <input id={`${id}-about`} name="about" type="text" defaultValue={typed?.about} placeholder="Our survey on how students write papers together" autoComplete="off" maxLength={300} />
          </div>
          {state.status === 'failed' && (
            <p className="alert" role="alert">
              {state.message}
            </p>
          )}
          <div className="btn-row">
            <button className="btn quiet" type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button className="btn primary" type="submit" disabled={sending}>
              {sending ? 'Creating…' : 'Create project'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
