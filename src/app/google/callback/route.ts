import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { GoogleError, STATE_COOKIE, connect, hasGoogle } from '@/lib/google';
import { safeNext } from '@/lib/safeNext';
import { createClient } from '@/lib/supabase/server';
import { getClaimedUser } from '@/lib/supabase/user';

/** Where Google sends you back. Stores your sign-in, then returns you to where you were. */
export async function GET(request: NextRequest) {
  if (!hasGoogle) return new NextResponse('Google Drive isn’t set up on this site yet.', { status: 404 });
  let saved: { state?: string; verifier?: string; next?: string; user?: string } = {};
  try {
    saved = JSON.parse(request.cookies.get(STATE_COOKIE)?.value ?? '{}');
  } catch {}
  const next = safeNext(saved.next);
  const back = (result: string) => {
    const url = new URL(next, request.url);
    url.searchParams.set('google', result);
    const res = NextResponse.redirect(url, 303);
    res.cookies.delete({ name: STATE_COOKIE, path: '/google' });
    return res;
  };

  const params = request.nextUrl.searchParams;
  const state = params.get('state') ?? '';
  const code = params.get('code');
  const same = !!saved.state && saved.state.length === state.length && timingSafeEqual(Buffer.from(saved.state), Buffer.from(state));
  if (!same || !saved.verifier) return back('expired');
  // You pressed Cancel on Google's screen.
  if (!code) return back('cancelled');

  const supabase = await createClient();
  const user = await getClaimedUser(supabase);
  if (!user || user.id !== saved.user) return back('expired');
  try {
    await connect(supabase, user.id, code, saved.verifier, request.nextUrl.origin);
  } catch (e) {
    if (!(e instanceof GoogleError)) throw e;
    if (e.problem === 'not-connected') return back('no-drive');
    console.error(e.message);
    return back('failed');
  }
  return back('connected');
}
