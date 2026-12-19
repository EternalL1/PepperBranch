'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { AuthorRing, RingLogo } from '@/components/landing/AuthorRing';
import { MIN_PASSWORD, hasSupabase } from '@/lib/supabase/config';
import { signIn, signInWithGoogle, signUp, type AuthState } from './actions';

const button =
  'inline-flex min-h-12 w-full items-center justify-center rounded-full border font-medium whitespace-nowrap no-underline transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-60';
const primary = `${button} border-primary bg-primary text-on-primary hover:border-primary-hover hover:bg-primary-hover`;
const secondary = `${button} border-line bg-(--hover) text-ink hover:border-line-strong hover:bg-selected`;

/*
 * The card is the glass material from theme.css, written as utilities so it
 * can drop away on phones, where the content fills the screen instead.
 * Bigger than a chip, so a deeper, softer shadow: it reads as a thicker pane.
 */
const card =
  'w-full max-w-[440px] px-6 py-10 text-center sm:rounded-[32px] sm:border sm:border-glass-edge sm:bg-surface sm:px-11 sm:py-12 sm:shadow-[0_40px_80px_-36px_rgb(0_0_0/0.35),0_2px_8px_rgb(0_0_0/0.04)] sm:[-webkit-backdrop-filter:var(--blur)] sm:[backdrop-filter:var(--blur)]';

/** The floating-label field: the label sits in the field and moves up once you focus or type, so it never disappears. */
const field =
  'peer h-[54px] w-full rounded-full border border-line bg-(--field) px-5 pt-4 text-base text-ink transition-[border-color,box-shadow] duration-150 outline-none focus:border-accent focus:shadow-[0_0_0_4px_var(--ring)] aria-invalid:border-danger';
const floating =
  'pointer-events-none absolute inset-y-0 left-5 flex origin-left items-center text-base text-muted transition-transform duration-200 ease-(--ease-out) peer-focus:-translate-y-[11px] peer-focus:scale-[0.78] peer-[:not(:placeholder-shown)]:-translate-y-[11px] peer-[:not(:placeholder-shown)]:scale-[0.78] motion-reduce:transition-none';

export type Mode = 'sign-in' | 'sign-up';

/**
 * Sign in or create an account, as one centred card (after Apple's sign-in):
 * the author-colour ring, a heading, Google, then email and password.
 * /sign-in and /get-started each show one mode and link to the other; both
 * keep `?next=` (an invite, say) so you land where you were going.
 */
export function SignInScreen({ heading, mode }: { heading: string; mode: Mode }) {
  return (
    <>
      {/* The way out: the page has no bar, so home stays one click away. */}
      <Link
        href="/"
        className="absolute top-4 left-4 inline-flex h-9 items-center gap-1 rounded-full pr-3.5 pl-2.5 text-sm text-muted no-underline transition-colors duration-200 hover:bg-(--hover) hover:text-ink"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 6-6 6 6 6" />
        </svg>
        PepperBranch
      </Link>
      <main className="flex min-h-svh items-center justify-center sm:px-6 sm:py-20">
        <div className={card}>
          <Flow heading={heading} mode={mode} />
        </div>
      </main>
    </>
  );
}

function Flow({ heading, mode }: { heading: string; mode: Mode }) {
  const next = useSearchParams().get('next') ?? '/projects';
  const [state, send, sending] = useActionState(mode === 'sign-up' ? signUp : signIn, { status: 'idle' } as AuthState);
  const [google, startGoogle, toGoogle] = useActionState(signInWithGoogle.bind(null, next), { status: 'idle' } as AuthState);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLHeadingElement>(null);
  // An error clears as soon as you edit, and returns if the next try is wrong too.
  const [editedAfter, setEditedAfter] = useState<AuthState | null>(null);
  const error = state.status === 'error' && editedAfter !== state ? state : google.status === 'error' ? google : null;

  // Move focus to what needs you: the field with the problem, or the "check your email" step.
  useEffect(() => {
    if (state.status === 'confirm') confirmRef.current?.focus();
    else if (state.status === 'error') (state.field === 'password' ? passwordRef : emailRef).current?.focus();
  }, [state]);

  const other = mode === 'sign-up' ? { text: 'Already have an account?', label: 'Sign in', href: '/sign-in' } : { text: 'New to PepperBranch?', label: 'Create an account', href: '/get-started' };
  const otherHref = next === '/projects' ? other.href : `${other.href}?next=${encodeURIComponent(next)}`;

  if (state.status === 'confirm') {
    return (
      <>
        <AuthorRing key="sent" className="mx-auto mb-7 w-[120px]">
          <RingLogo />
        </AuthorRing>
        <div role="status">
          <h1 ref={confirmRef} tabIndex={-1} className="text-[28px] leading-tight font-bold tracking-[-0.03em] outline-none">
            Confirm your email
          </h1>
          <p className="mt-2 text-pretty text-muted">
            We sent a link to
            <strong className="my-0.5 block font-semibold text-ink [overflow-wrap:anywhere]">
              <EmailAddress email={state.email} />
            </strong>
            Open it once, then sign in here.
          </p>
        </div>
        <Link className={`${secondary} mt-8`} href={`/sign-in${next === '/projects' ? '' : `?next=${encodeURIComponent(next)}`}`}>
          Back to sign in
        </Link>
      </>
    );
  }

  return (
    <>
      <AuthorRing key="start" className="mx-auto mb-7 w-[120px]">
        <RingLogo />
      </AuthorRing>
      <h1 className="text-[28px] leading-tight font-bold tracking-[-0.03em]">{heading}</h1>
      <p className="mt-2 text-pretty text-muted">Write papers together without overwriting each other.</p>

      {hasSupabase && (
        <>
          <form action={startGoogle} className="mt-8">
            <button type="submit" disabled={toGoogle} className={secondary}>
              <GoogleLogo />
              <span className="ml-2.5">{toGoogle ? 'Opening Google…' : 'Continue with Google'}</span>
            </button>
          </form>
          <p className="my-5 flex items-center gap-3 text-[0.85em] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line" aria-hidden="true">
            or
          </p>
        </>
      )}

      <form action={send} noValidate className={`${hasSupabase ? '' : 'mt-8 '}flex flex-col gap-3 text-left`} onInput={() => setEditedAfter(state)}>
        <input type="hidden" name="next" value={next} />
        <div className="relative">
          <input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete={mode === 'sign-up' ? 'email' : 'username'}
            inputMode="email"
            placeholder=" "
            defaultValue={state.status === 'error' ? state.email : undefined}
            aria-invalid={(error?.field === 'email') || undefined}
            aria-describedby={error ? 'auth-error' : undefined}
            // 16px text: iOS zooms the page into any field with smaller text.
            className={field}
          />
          <label htmlFor="email" className={floating}>
            Email
          </label>
        </div>
        {hasSupabase && (
          <div className="relative">
            <input
              ref={passwordRef}
              id="password"
              name="password"
              type="password"
              autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
              placeholder=" "
              minLength={mode === 'sign-up' ? MIN_PASSWORD : undefined}
              aria-invalid={(error?.field === 'password') || undefined}
              aria-describedby={[mode === 'sign-up' ? 'password-hint' : '', error ? 'auth-error' : ''].filter(Boolean).join(' ') || undefined}
              className={field}
            />
            <label htmlFor="password" className={floating}>
              {mode === 'sign-up' ? 'Choose a password' : 'Password'}
            </label>
          </div>
        )}
        {hasSupabase && mode === 'sign-up' && !error && (
          <p id="password-hint" className="m-0 px-5 text-[0.9em] text-muted">
            At least {MIN_PASSWORD} characters.
          </p>
        )}
        {error && (
          <p id="auth-error" role="alert" className="m-0 px-5 text-[0.93em] text-pretty text-danger">
            {error.message}
          </p>
        )}
        <button type="submit" disabled={sending} className={`${primary} mt-1`}>
          {sending ? (mode === 'sign-up' ? 'Creating your account…' : 'Signing in…') : mode === 'sign-up' ? 'Create account' : 'Sign in'}
        </button>
      </form>

      {hasSupabase ? (
        <p className="mt-6 text-[0.93em] text-muted">
          {other.text}{' '}
          <Link href={otherHref} className="font-medium text-ink">
            {other.label}
          </Link>
        </p>
      ) : (
        // Honest while the stand-in is in place (no Supabase in .env.local).
        <p className="mt-6 text-[0.9em] text-pretty text-muted">Sign-in isn’t connected yet, so for now any email signs you straight in.</p>
      )}
    </>
  );
}

/** Google's "G", in its own colours, as Google's sign-in guidelines ask. */
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** An email address with a preferred line break just before the @. */
function EmailAddress({ email }: { email: string }) {
  const at = email.lastIndexOf('@');
  if (at <= 0) return <>{email}</>;
  return (
    <>
      {email.slice(0, at)}
      <wbr />
      {email.slice(at)}
    </>
  );
}
