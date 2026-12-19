'use server';

import { redirect } from 'next/navigation';
import { endSession, startSession } from '@/lib/session';

export type SignInState =
  | { status: 'idle' }
  | { status: 'invalid'; email: string }
  | { status: 'sent'; email: string };

// Same rule as the design: something@something.something, no spaces.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Sends a sign-in link to the email address. The account is created the first
 * time someone signs in, so "Sign in" and "Start writing" both end up here.
 *
 * STAND-IN: nothing is sent yet; a valid address signs you straight in (see
 * lib/session.ts). When Supabase is set up, replace the marked lines with
 * `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo } })` and
 * return `invalid` or a send error from its result. The page needs no change.
 */
export async function requestSignInLink(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get('email') ?? '').trim();
  if (!EMAIL.test(email)) return { status: 'invalid', email };

  // TODO(Step 3, Supabase): send the sign-in link here and return
  // { status: 'sent', email } so the page shows "Check your email".
  // Until then, sign straight in so the pages after sign-in can be used.
  await startSession(email);
  redirect('/projects');
}

/** From Your profile: ends the session and shows the "You're signed out" screen. */
export async function signOut() {
  await endSession();
  redirect('/signed-out');
}
