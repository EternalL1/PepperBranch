'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { homePath } from '@/lib/home';
import { AGREE_FIRST, PRIVACY_UPDATED, TERMS_UPDATED } from '@/lib/legal';
import { safeNext } from '@/lib/safeNext';
import { endSession, startSession } from '@/lib/session';
import { MIN_PASSWORD, hasSupabase } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export type AuthState =
  | { status: 'idle' }
  /** Something to fix in the form; `field` is where focus goes. */
  | { status: 'error'; field: 'email' | 'password' | 'agree' | null; message: string; email: string }
  /** Account made, but Supabase wants the address confirmed first (only if "Confirm email" is on). */
  | { status: 'confirm'; email: string }
  /** The reset link is on its way. `sure` is false when we couldn't check there's an account. */
  | { status: 'sent'; email: string; sure: boolean }
  /** The new password is saved. */
  | { status: 'saved' };

// Same rule as the design: something@something.something, no spaces.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function origin() {
  const h = await headers();
  return h.get('origin') ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
}

function read(formData: FormData) {
  return { email: String(formData.get('email') ?? '').trim(), password: String(formData.get('password') ?? ''), next: safeNext(formData.get('next')) };
}

const err = (field: 'email' | 'password' | 'agree' | null, message: string, email: string): AuthState => ({ status: 'error', field, message, email });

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
  redirect(next === '/projects' ? await homePath(supabase) : next);
}

/** Make an account. With "Confirm email" off in Supabase you're signed in at once. */
export async function signUp(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password, next } = read(formData);
  if (!EMAIL.test(email)) return err('email', 'Enter a full email, like name@school.edu', email);
  if (hasSupabase && password.length < MIN_PASSWORD) return err('password', `Use at least ${MIN_PASSWORD} characters.`, email);
  if (!formData.has('agree')) return err('agree', AGREE_FIRST, email);
  if (!hasSupabase) {
    await startSession(email);
    redirect(next);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent(next)}`,
      // What you agreed to and when, kept with the account.
      data: { agreed: { at: new Date().toISOString(), terms: TERMS_UPDATED, privacy: PRIVACY_UPDATED } },
    },
  });
  if (error) {
    if (error.code === 'user_already_exists') return err('email', 'There’s already an account with this email. Sign in instead.', email);
    if (error.code === 'weak_password') return err('password', 'Choose a harder password to guess.', email);
    return failed(error, email);
  }
  if (!data.session) return { status: 'confirm', email };
  redirect(next);
}

/**
 * Forgot password: emails a link that opens /new-password, or says no account
 * uses the address. Supabase only emails addresses with an account, and limits how often.
 */
export async function sendReset(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const { email } = read(formData);
  if (!EMAIL.test(email)) return err('email', 'Enter a full email, like name@school.edu', email);
  const supabase = await createClient();
  // Null when too many people have asked lately (has_account.sql): carry on without knowing.
  const { data: exists, error: unknown } = await supabase.rpc('has_account', { p_email: email });
  if (unknown) console.error('Checking for an account failed:', unknown.message);
  if (exists === false) return err('email', 'No vDocs account uses this email. Check it for typos, or create an account.', email);
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${await origin()}/auth/confirm?next=/new-password` });
  // Asked again too soon: nothing new is sent, and the last link still works.
  if (error && !/only request this after/i.test(error.message)) return failed(error, email);
  return { status: 'sent', email, sure: exists === true };
}

/** Saves a new password for whoever the reset link signed in, and signs out their other devices. */
export async function setPassword(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const { password } = read(formData);
  if (password.length < MIN_PASSWORD) return err('password', `Use at least ${MIN_PASSWORD} characters.`, '');
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === 'same_password') return err('password', 'That’s already your password. Choose a new one.', '');
    if (error.code === 'weak_password') return err('password', 'Choose a harder password to guess.', '');
    if (error.name === 'AuthSessionMissingError' || error.code === 'session_not_found') redirect('/link-expired');
    return failed(error, '');
  }
  const { error: others } = await supabase.auth.signOut({ scope: 'others' });
  if (others) console.error('Signing out other devices failed:', others.message);
  return { status: 'saved' };
}

function failed(error: { message: string; status?: number; code?: string }, email: string): AuthState {
  // Supabase checks that the address can get email (a typo like @gmial.con can't).
  if (error.code === 'email_address_invalid') return err('email', 'That address can’t get email. Check it for typos.', email);
  console.error('Sign-in or password reset failed:', error.message);
  // Switched off in the Supabase dashboard (Authentication → Sign In / Providers).
  if (error.code === 'email_provider_disabled' || error.code === 'signup_disabled' || /signups? (are|is) disabled/i.test(error.message))
    return err(null, 'Creating accounts is turned off right now. Ask the project owner.', email);
  // Supabase's built-in sender: only a couple of emails an hour (to confirm an address or reset a password).
  if (error.code === 'over_email_send_rate_limit' || /email rate limit/i.test(error.message))
    return err(null, 'We couldn’t send the email: too many were sent in the last hour. Try again later.', email);
  if (error.status === 429) return err(null, 'Too many tries in a short time. Wait a few minutes, then try again.', email);
  return err(null, 'Something went wrong. Try again in a moment.', email);
}

/** From Your profile: ends the session and shows the "You're signed out" screen. */
export async function signOut() {
  await endSession();
  redirect('/signed-out');
}
