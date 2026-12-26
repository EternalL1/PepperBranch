'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { attempt } from '@/lib/attempt';
import { sendReset, type AuthState } from '../sign-in/actions';
import { AuthCard, EmailAddress, field, floating, primary, secondary } from '../sign-in/SignInScreen';

/** Forgot password: type your email, get a link that opens /new-password. */
export function ForgotPassword() {
  const [state, send, sending] = useActionState(
    (previous: AuthState, form: FormData): Promise<AuthState> =>
      attempt(
        () => sendReset(previous, form),
        (message) => ({ status: 'error', field: null, message, email: String(form.get('email') ?? '') }),
      ),
    { status: 'idle' } as AuthState,
  );
  const [editedAfter, setEditedAfter] = useState<AuthState | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const error = state.status === 'error' && editedAfter !== state ? state : null;

  useEffect(() => {
    if (state.status === 'sent') sentRef.current?.focus();
    else if (state.status === 'error') emailRef.current?.focus();
  }, [state]);

  if (state.status === 'sent') {
    return (
      <AuthCard>
        <div role="status">
          <h1 ref={sentRef} tabIndex={-1} className="text-[28px] leading-tight font-bold tracking-[-0.03em] outline-none">
            Check your email
          </h1>
          <p className="mt-3 font-semibold [overflow-wrap:anywhere]">
            <EmailAddress email={state.email} />
          </p>
          <p className="mt-1 text-balance text-muted">
            {state.sure ? 'A link to set a new password is on its way.' : 'If this address has an account, a link to set a new password is on its way.'}
          </p>
          {/* Set apart by a line, not a filled box: that would look like the button below it. */}
          <div className="mt-6 border-t border-line pt-6 text-[0.93em]">
            <p className="font-medium">No need to ask again</p>
            <p className="mt-1 text-balance text-muted">A new link cancels this one. It works once, for an hour, and may land in your spam folder.</p>
          </div>
        </div>
        <Link className={`${secondary} mt-8`} href="/sign-in">
          Back to sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <h1 className="text-[28px] leading-tight font-bold tracking-[-0.03em]">Forgot your password?</h1>
      <p className="mt-2 text-pretty text-muted">We’ll email you a link to set a new one.</p>
      <form action={send} noValidate className="mt-8 flex flex-col gap-3 text-left" onInput={() => setEditedAfter(state)}>
        <div className="relative">
          <input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            placeholder=" "
            defaultValue={state.status === 'error' ? state.email : undefined}
            aria-invalid={error?.field === 'email' || undefined}
            aria-describedby={error ? 'auth-error' : undefined}
            className={field}
          />
          <label htmlFor="email" className={floating}>
            Email
          </label>
        </div>
        {error && (
          <p id="auth-error" role="alert" className="m-0 px-5 text-[0.93em] text-pretty text-danger">
            {error.message}
          </p>
        )}
        <button type="submit" disabled={sending} className={`${primary} mt-1`}>
          {sending ? 'Sending…' : 'Email me a link'}
        </button>
      </form>
      <p className="mt-6 text-[0.93em] text-muted">
        <Link href="/sign-in" className="font-medium text-ink">
          Back to sign in
        </Link>
        {' · '}
        <Link href="/get-started" className="font-medium text-ink">
          Create an account
        </Link>
      </p>
    </AuthCard>
  );
}
