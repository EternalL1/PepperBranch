'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AuthorRing, RingLogo } from '@/components/landing/AuthorRing';
import { MIN_PASSWORD, hasSupabase } from '@/lib/supabase/config';
import { attempt } from '@/lib/attempt';
import { AGREE_FIRST } from '@/lib/legal';
import { signIn, signUp, type AuthState } from './actions';

const button =
  'inline-flex min-h-12 w-full items-center justify-center rounded-full border font-medium whitespace-nowrap no-underline transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-60';
export const primary = `${button} border-primary bg-primary text-on-primary hover:border-primary-hover hover:bg-primary-hover`;
export const secondary = `${button} border-line bg-(--hover) text-ink hover:border-line-strong hover:bg-selected`;

/*
 * The card is the glass material from theme.css, written as utilities so it
 * can drop away on phones, where the content fills the screen instead.
 * Bigger than a chip, so a deeper, softer shadow: it reads as a thicker pane.
 */
const card =
  'w-full max-w-[440px] px-6 py-10 text-center sm:rounded-[32px] sm:border sm:border-glass-edge sm:bg-surface sm:px-11 sm:py-12 sm:shadow-[0_40px_80px_-36px_rgb(0_0_0/0.35),0_2px_8px_rgb(0_0_0/0.04)] sm:[-webkit-backdrop-filter:var(--blur)] sm:[backdrop-filter:var(--blur)]';

/** The floating-label field: the label sits in the field and moves up once you focus or type, so it never disappears. */
export const field =
  'peer h-[54px] w-full rounded-full border border-line bg-(--field) px-5 pt-4 text-base text-ink transition-[border-color,box-shadow] duration-150 outline-none focus:border-accent focus:shadow-[0_0_0_4px_var(--ring)] aria-invalid:border-danger';
export const floating =
  'pointer-events-none absolute inset-y-0 left-5 flex origin-left items-center text-base text-muted transition-transform duration-200 ease-(--ease-out) peer-focus:-translate-y-[11px] peer-focus:scale-[0.78] peer-[:not(:placeholder-shown)]:-translate-y-[11px] peer-[:not(:placeholder-shown)]:scale-[0.78] motion-reduce:transition-none';

export type Mode = 'sign-in' | 'sign-up';

/**
 * Sign in or create an account, as one centred card (after Apple's sign-in):
 * the author-colour ring, a heading, then email and password.
 * /sign-in and /get-started each show one mode and link to the other; both
 * keep `?next=` (an invite, say) so you land where you were going.
 */
export function SignInScreen({ heading, mode }: { heading: string; mode: Mode }) {
  return (
    <AuthCard>
      <Flow heading={heading} mode={mode} />
    </AuthCard>
  );
}

/** The centred card on its own page, under the author-colour ring, with a link home. Also holds the password reset steps. */
export function AuthCard({ mark = <RingLogo />, children }: { mark?: ReactNode; children: ReactNode }) {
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
        vDocs
      </Link>
      <main className="flex min-h-svh items-center justify-center sm:px-6 sm:py-20">
        <div className={card}>
          <AuthorRing className="mx-auto mb-7 w-[120px]">{mark}</AuthorRing>
          {children}
        </div>
      </main>
    </>
  );
}

function Flow({ heading, mode }: { heading: string; mode: Mode }) {
  const next = useSearchParams().get('next') ?? '/projects';
  const [state, send, sending] = useActionState(
    (previous: AuthState, form: FormData): Promise<AuthState> =>
      attempt(
        () => (mode === 'sign-up' ? signUp : signIn)(previous, form),
        (message) => ({ status: 'error', field: null, message, email: String(form.get('email') ?? '') }),
      ),
    { status: 'idle' } as AuthState,
  );
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const agreeRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLHeadingElement>(null);
  // The form empties itself after each try; this keeps your tick.
  const [agreed, setAgreed] = useState(false);
  const [missedTick, setMissedTick] = useState(false);
  // An error clears as soon as you edit, and returns if the next try is wrong too.
  const [editedAfter, setEditedAfter] = useState<AuthState | null>(null);
  const error = missedTick ? { field: 'agree', message: AGREE_FIRST } : state.status === 'error' && editedAfter !== state ? state : null;

  // Caught before the form is sent, which would empty the password too.
  function checkTick(e: FormEvent) {
    if (mode === 'sign-in' || agreed) return;
    e.preventDefault();
    setMissedTick(true);
    agreeRef.current?.focus();
  }


  // Move focus to what needs you: the field with the problem, or the "check your email" step.
  useEffect(() => {
    if (state.status === 'confirm') confirmRef.current?.focus();
    else if (state.status === 'error') ({ password: passwordRef, agree: agreeRef, email: emailRef })[state.field ?? 'email'].current?.focus();
  }, [state]);

  const other = mode === 'sign-up' ? { text: 'Already have an account?', label: 'Sign in', href: '/sign-in' } : { text: 'New to vDocs?', label: 'Create an account', href: '/get-started' };
  const otherHref = next === '/projects' ? other.href : `${other.href}?next=${encodeURIComponent(next)}`;

  if (state.status === 'confirm') {
    return (
      <>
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
      <h1 className="text-[28px] leading-tight font-bold tracking-[-0.03em]">{heading}</h1>
      <p className="mt-2 text-pretty text-muted">Write papers together without overwriting each other.</p>

      <form
        action={send}
        noValidate
        className="mt-8 flex flex-col gap-3 text-left"
        onSubmit={checkTick}
        onInput={() => {
          setEditedAfter(state);
          setMissedTick(false);
        }}
      >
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
        {hasSupabase && mode === 'sign-in' && (
          <Link href="/forgot-password" className="self-start px-5 text-[0.93em] text-muted">
            Forgot your password?
          </Link>
        )}
        {mode === 'sign-up' && (
          <label className="flex cursor-pointer items-start gap-2.5 px-5 py-1 text-[0.93em] text-pretty text-muted">
            <input
              ref={agreeRef}
              name="agree"
              type="checkbox"
              required
              defaultChecked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              aria-invalid={(error?.field === 'agree') || undefined}
              aria-describedby={error?.field === 'agree' ? 'auth-error' : undefined}
              className="mt-0.5 size-[18px] flex-none cursor-pointer accent-accent"
            />
            {/* In a new tab, so what you typed here stays. */}
            <span>
              I agree to the{' '}
              <Link href="/terms" target="_blank" className="text-ink underline">
                terms
              </Link>{' '}
              and have read the{' '}
              <Link href="/privacy" target="_blank" className="text-ink underline">
                privacy policy
              </Link>
              .
            </span>
          </label>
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

/** An email address with a preferred line break just before the @. */
export function EmailAddress({ email }: { email: string }) {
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
