import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { hasSupabase, supabaseKey, supabaseUrl } from './config';

/** How long you stay signed in without using vDocs: lab computers are shared, and people forget to sign out. */
export const IDLE_LIMIT = 24 * 60 * 60 * 1000;
/** The cookie that remembers when you last used it. */
const SEEN = 'vdocs-seen';
const MINUTE = 60 * 1000;

/**
 * Keeps the sign-in fresh: checks the cookie (locally, see user.ts), which
 * renews it when it's about to expire, and passes any new cookie on to both
 * the page (via the request) and the browser (via the response). After a day
 * without use, it signs you out instead.
 */
export async function updateSession(request: NextRequest) {
  // Pages can't see their own address; sending you to sign in needs it, to bring you back (TopBar.tsx).
  request.headers.set('x-path', request.nextUrl.pathname + request.nextUrl.search);
  let response = NextResponse.next({ request });
  if (!hasSupabase) return response;

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  const now = Date.now();
  const seen = Number(request.cookies.get(SEEN)?.value);
  if (seen && now - seen > IDLE_LIMIT) {
    await supabase.auth.signOut({ scope: 'local' });
    // Even if Supabase couldn't be reached, this browser forgets the session.
    const old = request.cookies.getAll().filter(({ name }) => name === SEEN || /^sb-.+-auth-token/.test(name));
    for (const { name } of old) request.cookies.delete(name);
    response = NextResponse.next({ request });
    // A button pressed on a page left open says to sign in and keeps what you
    // typed. Changing cookies here would reload that page, so the next page does it.
    const pressed = request.headers.has('next-action') && !/^\/(sign-in|get-started)$/.test(request.nextUrl.pathname);
    if (!pressed) for (const { name } of old) response.cookies.delete(name);
    return response;
  }

  // Nothing else may talk to Supabase before this call, or sessions can drop at random.
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    // Or the next sign-in would start with an old time.
    if (request.cookies.has(SEEN)) response.cookies.delete(SEEN);
  } else if (!seen || now - seen > MINUTE) {
    response.cookies.set(SEEN, String(now), { httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:', maxAge: 400 * 24 * 60 * 60 });
  }
  return response;
}
