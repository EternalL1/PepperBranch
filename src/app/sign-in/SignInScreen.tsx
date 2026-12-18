'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/landing/AuthorRing';
import { requestSignInLink, type SignInState } from './actions';

const button =
  'inline-flex min-h-[46px] w-full items-center justify-center rounded-full border font-medium whitespace-nowrap no-underline transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-60';
const primary = `${button} border-primary bg-primary text-on-primary hover:border-primary-hover hover:bg-primary-hover`;
const secondary = `${button} border-line bg-(--hover) text-ink hover:border-line-strong hover:bg-selected`;

/**
 * Sign in with an email link (design/sign-in.html): enter an email, then
 * "Check your email". Used by /sign-in and /get-started with their own heading.
 * "Use a different email" starts a fresh form, so a new attempt never shows
 * the last one's state.
 */
export function SignInScreen({ heading }: { heading: string }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <>
      <header className="glass sticky top-3 z-10 mx-3 mt-3 flex h-12 items-center rounded-full px-2 lg:mx-auto lg:max-w-4xl">
        <Link href="/" className="inline-flex items-center gap-2 pl-2 text-sm font-semibold tracking-tight text-ink no-underline sm:pl-2.5">
          <Logo size={20} /> PepperBranch
        </Link>
      </header>
      <main className="mx-auto flex max-w-[420px] flex-col gap-5 px-6 pt-[72px] pb-16">
        <Flow key={attempt} heading={heading} onRestart={() => setAttempt((n) => n + 1)} restarted={attempt > 0} />
      </main>
    </>
  );
}

function Flow({ heading, onRestart, restarted }: { heading: string; onRestart: () => void; restarted: boolean }) {
  const [state, send, sending] = useActionState(requestSignInLink, { status: 'idle' } as SignInState);
  const emailRef = useRef<HTMLInputElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  // The error clears as soon as the address is edited (as in the design), and
  // returns if the next attempt is wrong too: `editedAfter` remembers which result was edited.
  const [editedAfter, setEditedAfter] = useState<SignInState | null>(null);
  const invalid = state.status === 'invalid';
  const showError = invalid && editedAfter !== state;

  // Move focus to what changed: the error, the "check your email" step, or a fresh field.
  useEffect(() => {
    if (state.status === 'sent') sentRef.current?.focus();
    else if (invalid || restarted) emailRef.current?.focus();
  }, [state, invalid, restarted]);

  if (state.status === 'sent') {
    return (
      <>
        <div role="status">
          <h1 ref={sentRef} tabIndex={-1} className="text-[32px] leading-tight font-bold tracking-[-0.03em] outline-none">
            Check your email
          </h1>
          <p className="mt-1.5 text-muted">
            We sent a link to <strong className="font-semibold text-ink">{state.email}</strong>. Open it on this device to sign in.
          </p>
        </div>
        <button type="button" className={secondary} onClick={onRestart}>
          Use a different email
        </button>
        {/* Honest while the stand-in is in place; remove with the TODO in actions.ts. */}
        <p className="m-0 text-[0.9em] text-muted">Sign-in emails aren’t connected yet, so no email was actually sent.</p>
      </>
    );
  }

  return (
    <>
      <div>
        <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">{heading}</h1>
        <p className="mt-1.5 text-muted">Write papers together without overwriting each other.</p>
      </div>
      <form action={send} noValidate className="flex flex-col gap-2">
        <label htmlFor="email" className="font-semibold">
          Email
        </label>
        <input
          ref={emailRef}
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@school.edu"
          defaultValue={invalid ? state.email : undefined}
          // 16px on phones: iOS zooms the page into any field with smaller text.
          onInput={() => setEditedAfter(state)}
          aria-invalid={showError || undefined}
          aria-describedby={showError ? 'email-error' : undefined}
          className="min-h-11 w-full rounded-full max-sm:text-base border border-line bg-(--field) px-[18px] py-2.5 text-ink transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-muted placeholder:opacity-80 focus:border-accent focus:shadow-[0_0_0_4px_var(--ring)] aria-invalid:border-danger"
        />
        {showError && (
          <p id="email-error" role="alert" className="m-0 text-[0.93em] text-danger">
            Enter a full email address, like name@school.edu.
          </p>
        )}
        <button type="submit" disabled={sending} className={`${primary} mt-2`}>
          {sending ? 'Sending…' : 'Email me a sign-in link'}
        </button>
      </form>
      <p className="m-0 text-[0.9em] text-muted">No password needed. Your account is created the first time you sign in.</p>
    </>
  );
}
