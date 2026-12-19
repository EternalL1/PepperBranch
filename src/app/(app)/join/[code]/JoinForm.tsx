'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { joinWithEmail, type JoinState } from './actions';

/** One email field (design/join.html). The error clears as you type and comes back if the next try is wrong too. */
export function JoinForm({ code }: { code: string }) {
  const [state, send, sending] = useActionState(joinWithEmail.bind(null, code), { status: 'idle' } as JoinState);
  const [editedAfter, setEditedAfter] = useState<JoinState | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const invalid = state.status === 'invalid';
  const showError = invalid && editedAfter !== state;

  useEffect(() => {
    if (invalid) ref.current?.focus();
  }, [state, invalid]);

  return (
    <>
      <form className="field" action={send} noValidate>
        <label htmlFor="email">Email</label>
        <input
          ref={ref}
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@school.edu"
          defaultValue={invalid ? state.email : undefined}
          onInput={() => setEditedAfter(state)}
          aria-invalid={showError || undefined}
          aria-describedby={showError ? 'email-error' : undefined}
        />
        {showError && (
          <p className="alert" id="email-error" role="alert">
            Enter a full email address, like name@school.edu.
          </p>
        )}
        <button className="btn primary" type="submit" disabled={sending}>
          {sending ? 'Joining…' : 'Join with email'}
        </button>
      </form>
      <p className="fine">Sign-in emails aren’t connected yet, so for now this signs you straight in. Your account is created the first time you sign in.</p>
    </>
  );
}
