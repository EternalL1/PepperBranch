'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { endSession, startSession } from '@/lib/session';
import { MIN_PASSWORD, hasSupabase } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export type AuthState =
  | { status: 'idle' }
  /** Something to fix in the form; `field` is where focus goes. */
  | { status: 'error'; field: 'email' | 'password' | null; message: string; email: string }
  /** Account made, but Supabase wants the address confirmed first (only if "Confirm email" is on). */
  | { status: 'confirm'; email: string };

// Same rule as the design: something@something.something, no spaces.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Only paths on this site, so a link can't send you somewhere else after signing in. */
function safeNext(next: FormDataEntryValue | string | null) {
  const s = typeof next === 'string' ? next : '';
  return s.startsWith('/') && !s.startsWith('//') ? s : '/projects';
}

async function origin() {
  const h = await headers();
  return h.get('origin') ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
}

function read(formData: FormData) {
  return { email: String(formData.get('email') ?? '').trim(), password: String(formData.get('password') ?? ''), next: safeNext(formData.get('next')) };
}

const err = (field: 'email' | 'password' | null, message: string, email: string): AuthState => ({ status: 'error', field, message, email });

/** Sign in with your email and password. Without Supabase, any valid address signs you straight in. */
export async function signIn(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password, next } = read(formData);
  if (!EMAIL.test(email)) return err('email', 'Enter a full email, like name@school.edu', email);
  if (!hasSupabase) {
    await startSession(email);
    redirect(next);
  }
  if (!password) return err('password', 'Enter your password.', email);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === 'email_not_confirmed') return { status: 'confirm', email };
    if (error.code === 'invalid_credentials') return err('password', 'That email and password don’t match. Check both, or create an account.', email);
    return failed(error, email);
  }
  redirect(next);
}

/** Make an account. With "Confirm email" off in Supabase you're signed in at once. */
export async function signUp(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password, next } = read(formData);
  if (!EMAIL.test(email)) return err('email', 'Enter a full email, like name@school.edu', email);
  if (!hasSupabase) {
    await startSession(email);
    redirect(next);
  }
  if (password.length < MIN_PASSWORD) return err('password', `Use at least ${MIN_PASSWORD} characters.`, email);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent(next)}` } });
  if (error) {
    if (error.code === 'user_already_exists') return err('email', 'There’s already an account with this email. Sign in instead.', email);
    if (error.code === 'weak_password') return err('password', 'Choose a harder password to guess.', email);
    return failed(error, email);
  }
  if (!data.session) return { status: 'confirm', email };
  redirect(next);
}

function failed(error: { message: string; status?: number; code?: string }, email: string): AuthState {
  console.error('Sign-in failed:', error.message);
  // Switched off in the Supabase dashboard (Authentication → Sign In / Providers).
  if (error.code === 'email_provider_disabled' || error.code === 'signup_disabled' || /signups? (are|is) disabled/i.test(error.message))
    return err(null, 'Creating accounts is turned off right now. Ask the project owner.', email);
  // Supabase's built-in sender: only a couple of emails an hour (here, the "confirm your email" one).
  if (error.code === 'over_email_send_rate_limit' || /email rate limit/i.test(error.message))
    return err(null, 'We couldn’t send the confirmation email: too many were sent in the last hour. Try again later.', email);
  if (error.status === 429) return err(null, 'Too many tries in a short time. Wait a few minutes, then try again.', email);
  return err(null, 'Something went wrong. Try again in a moment.', email);
}

/** From Your profile: ends the session and shows the "You're signed out" screen. */
export async function signOut() {
  await endSession();
  redirect('/signed-out');
}
