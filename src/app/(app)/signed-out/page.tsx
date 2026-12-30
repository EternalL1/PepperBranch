import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthorRing, RingLogo } from '@/components/landing/AuthorRing';
import { ForgetWordFiles } from './ForgetWordFiles';

export const metadata: Metadata = { title: 'Signed out · vDocs' };

/** After Sign out (design/profile.html, "Signed out"): one centred moment, the ring of every author colour. */
export default function SignedOutPage() {
  // -mb-16 takes back .app's bottom padding, so the page is exactly one screen.
  return (
    <main className="-mb-16 min-h-svh max-w-[640px]! items-center justify-center gap-0! py-10! text-center">
      <ForgetWordFiles unsaved />
      <AuthorRing className="mb-11 w-[min(240px,58vw)]">
        <RingLogo />
      </AuthorRing>
      <div role="status">
        <h1 className="text-[clamp(32px,6vw,46px)]! tracking-[-0.03em]!">You’re signed out.</h1>
        <p className="lede mt-4! text-[clamp(16px,2.4vw,19px)] leading-normal">
          Your drafts and versions are safe.
          <br />
          Sign in again to keep writing with your group.
        </p>
      </div>
      <Link className="btn primary mt-10 min-w-28" href="/sign-in">
        Sign in
      </Link>
    </main>
  );
}
