'use client';

import type { EmailOtpType } from '@supabase/supabase-js';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/browser';

/** Only paths on this site, so a link can't send you somewhere else after signing in. */
const safeNext = (next: string | null) => (next && next.startsWith('/') && !next.startsWith('//') ? next : '/projects');

/**
 * Turns the link into a session cookie, then goes on to `next`. Handles each
 * kind of link Supabase can send: a `code` (Google, and links opened in the
 * browser that asked), the session in the #hash, or a `token_hash` (custom
 * email templates). A used or expired link goes to "This sign-in link has expired".
 */
export function Confirm() {
  const router = useRouter();
  const params = useSearchParams();
  // Once only: each link works a single time, and React runs effects twice in development.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const supabase = createClient();
      const hash = new URLSearchParams(location.hash.slice(1));
      const accessToken = hash.get('access_token');
      const refreshToken = hash.get('refresh_token');
      const tokenHash = params.get('token_hash');
      const type = params.get('type') as EmailOtpType | null;
      const code = params.get('code');

      let ok = false;
      if (accessToken && refreshToken) ok = !(await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })).error;
      else if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
      else if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
      // Leaves the tokens out of the history, and lets the server see the new cookie.
      router.replace(ok ? safeNext(params.get('next')) : '/link-expired');
      router.refresh();
    })();
  }, [params, router]);

  return <p role="status">Signing you in…</p>;
}
