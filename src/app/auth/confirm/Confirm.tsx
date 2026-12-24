'use client';

import { safeNext } from '@/lib/safeNext';
import type { EmailOtpType } from '@supabase/supabase-js';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/browser';
import { primary, secondary } from '../../sign-in/SignInScreen';

/** How long to wait before offering another way in. */
const SLOW_MS = 10_000;

/**
 * Turns the link into a session cookie, then goes on to `next`. Handles each
 * kind of link Supabase can send: a `code` (links opened in the browser that
 * asked), the session in the #hash, or a `token_hash` (custom
 * email templates). A used or expired link goes to "This link no longer works".
 * If it takes too long, or the connection drops, it offers another way in.
 */
export function Confirm() {
  const router = useRouter();
  const params = useSearchParams();
  // Once only: each link works a single time, and React runs effects twice in development.
  const started = useRef(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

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
    })().catch(() => setSlow(true));
  }, [params, router]);

  return slow ? <Slow /> : <SigningIn />;
}

const heading = 'text-[28px] leading-tight font-bold tracking-[-0.03em]';

export function SigningIn() {
  return (
    <div role="status">
      <h1 className={heading}>Signing you in…</h1>
      <p className="mt-2 text-pretty text-muted">This only takes a moment.</p>
    </div>
  );
}

function Slow() {
  return (
    <>
      <div role="status">
        <h1 className={heading}>This is taking a while</h1>
        <p className="mt-2 text-pretty text-muted">Check your connection. You can sign in with your password, or get a new link.</p>
      </div>
      <div className="mt-8 flex flex-col gap-3">
        <Link className={primary} href="/sign-in">
          Sign in
        </Link>
        <Link className={secondary} href="/forgot-password">
          Email me a new link
        </Link>
      </div>
    </>
  );
}
