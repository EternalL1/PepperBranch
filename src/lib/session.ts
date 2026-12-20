import { cookies } from 'next/headers';
import { hasSupabase } from './supabase/config';
import { createClient } from './supabase/server';
import { getClaimedUser } from './supabase/user';

/*
 * Who's signed in.
 *
 * With Supabase set up (see .env.example), the session is Supabase's: its
 * cookie is checked on every call (supabase/user.ts), and renewed by proxy.ts.
 *
 * Without it, a STAND-IN keeps the app usable: a cookie holding the email you
 * typed, unchecked. Anyone can claim any address, so it only ever shows the
 * sample projects.
 */
const COOKIE = 'pb-session';

export type SignedIn = { id: string | null; email: string };

export async function getSignedIn(): Promise<SignedIn | null> {
  if (hasSupabase) {
    const supabase = await createClient();
    const user = await getClaimedUser(supabase);
    return user?.email ? { id: user.id, email: user.email } : null;
  }
  const email = (await cookies()).get(COOKIE)?.value;
  return email ? { id: null, email } : null;
}

export async function getSignedInEmail(): Promise<string | null> {
  return (await getSignedIn())?.email ?? null;
}

/** Stand-in only, from a server action: cookies can't be set while a page renders. */
export async function startSession(email: string) {
  (await cookies()).set(COOKIE, email, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function endSession() {
  if (hasSupabase) await (await createClient()).auth.signOut({ scope: 'local' }); // This device only: Supabase's default signs you out everywhere.
  (await cookies()).delete(COOKIE);
}
