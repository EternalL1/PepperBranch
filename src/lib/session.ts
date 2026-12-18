import { cookies } from 'next/headers';

/*
 * STAND-IN SESSION, until Supabase Auth (Step 3).
 *
 * The cookie holds the email you typed, unchecked: anyone can claim any
 * address. That's fine while there's no data to protect, and it lets the
 * pages after sign-in be built now. Supabase replaces this file: its client
 * keeps the real session, and getSignedInEmail becomes `supabase.auth.getUser()`.
 */
const COOKIE = 'pb-session';

export async function getSignedInEmail(): Promise<string | null> {
  return (await cookies()).get(COOKIE)?.value ?? null;
}

/** Only from a server action: cookies can't be set while a page renders. */
export async function startSession(email: string) {
  (await cookies()).set(COOKIE, email, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
