import { createHash, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { SCOPE, STATE_COOKIE, hasGoogle, redirectUri } from '@/lib/google';
import { safeNext } from '@/lib/safeNext';
import { createClient } from '@/lib/supabase/server';
import { getClaimedUser } from '@/lib/supabase/user';

/**
 * Sends you to Google to let vDocs use the files it makes in your
 * Drive. The code Google sends back is only accepted with the secret kept in
 * a cookie here, so no other site can connect your account to theirs.
 */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get('next'));
  if (!hasGoogle) return new NextResponse('Google Drive isn’t set up on this site yet.', { status: 404 });
  const user = await getClaimedUser(await createClient());
  if (!user) return NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(next)}`, request.url), 303);

  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(request.nextUrl.origin),
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();

  const res = NextResponse.redirect(url, 303);
  res.cookies.set(STATE_COOKIE, JSON.stringify({ state, verifier, next, user: user.id }), {
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:',
    sameSite: 'lax',
    path: '/google',
    maxAge: 600,
  });
  return res;
}
