import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { hasSupabase, supabaseKey, supabaseUrl } from './config';

/**
 * Keeps the sign-in fresh: checks the cookie (locally, see user.ts), which
 * renews it when it's about to expire, and passes any new cookie on to both
 * the page (via the request) and the browser (via the response).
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
  // Nothing may run between creating the client and this call, or sessions can drop at random.
  await supabase.auth.getClaims();
  return response;
}
