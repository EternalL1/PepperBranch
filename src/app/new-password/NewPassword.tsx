'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { RingKey } from '@/components/landing/AuthorRing';
import { MIN_PASSWORD } from '@/lib/supabase/config';
import { attempt } from '@/lib/attempt';
import { setPassword, type AuthState } from '../sign-in/actions';
import { AuthCard, field, floating, primary } from '../sign-in/SignInScreen';

/** Choose a new password, after the link in the reset email signed you in. */
export function NewPassword({ email }: { email: string }) {
  const [state, send, sending] = useActionState(
    (previous: AuthState, form: FormData): Promise<AuthState> =>
      attempt(
        () => setPassword(previous, form),
        (message) => ({ status: 'error', field: null, message, email: String(form.get('email') ?? '') }),
      ),
    { status: 'idle' } as AuthState,
  );
  const [editedAfter, setEditedAfter] = useState<AuthState | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const savedRef = useRef<HTMLHeadingElement>(null);
  const error = state.status === 'error' && editedAfter !== state ? state : null;

  useEffect(() => {
    if (state.status === 'saved') savedRef.current?.focus();
    else if (state.status === 'error') passwordRef.current?.focus();
  }, [state]);

  if (state.status === 'saved') {
    return (
      <AuthCard>
        <div role="status">
          <h1 ref={savedRef} tabIndex={-1} className="text-[28px] leading-tight font-bold tracking-[-0.03em] outline-none">
            Your password is changed
          </h1>
          <p className="mt-2 text-pretty text-muted">You’re signed in here. Other devices need the new password.</p>
        </div>
        <Link className={`${primary} mt-8`} href="/projects">
          Go to your projects
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard mark={<RingKey />}>
      <h1 className="text-[28px] leading-tight font-bold tracking-[-0.03em]">Set a new password</h1>
      <p className="mt-2 text-pretty text-muted [overflow-wrap:anywhere]">For {email}</p>
      <form action={send} noValidate className="mt-8 flex flex-col gap-3 text-left" onInput={() => setEditedAfter(state)}>
        {/* Tells password managers whose password this is. */}
        <input type="email" name="email" autoComplete="username" defaultValue={email} readOnly hidden />
        <div className="relative">
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder=" "
            minLength={MIN_PASSWORD}
            aria-invalid={error?.field === 'password' || undefined}
            aria-describedby={error ? 'auth-error' : 'password-hint'}
            className={field}
          />
          <label htmlFor="password" className={floating}>
            New password
          </label>
        </div>
        {error ? (
          <p id="auth-error" role="alert" className="m-0 px-5 text-[0.93em] text-pretty text-danger">
            {error.message}
          </p>
        ) : (
          <p id="password-hint" className="m-0 px-5 text-[0.9em] text-muted">
            At least {MIN_PASSWORD} characters.
          </p>
        )}
        <button type="submit" disabled={sending} className={`${primary} mt-1`}>
          {sending ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </AuthCard>
  );
}
