'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { hasSupabase } from '@/lib/supabase/config';
import { joinWithEmail, type JoinState } from './actions';

/**
 * Not signed in yet. With Supabase: make an account or sign in, which brings
 * you back here, where Join is one button. Without it (the stand-in), one email
 * field signs you straight in (design/join.html).
 */
export function JoinForm({ code }: { code: string }) {
  if (hasSupabase) {
    const next = `?next=${encodeURIComponent(`/join/${code}`)}`;
    return (
      <>
        <Link className="btn primary" href={`/get-started${next}`}>
          Create an account to join
        </Link>
        <p className="fine">
          Already have one? <Link href={`/sign-in${next}`}>Sign in</Link>
        </p>
      </>
    );
  }
  return <StandInForm code={code} />;
}

/** The error clears as you type and comes back if the next try is wrong too. */
function StandInForm({ code }: { code: string }) {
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
      <p className="fine">Sign-in isn’t connected yet, so for now this signs you straight in.</p>
    </>
  );
}
