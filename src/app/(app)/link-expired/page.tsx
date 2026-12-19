import type { Metadata } from 'next';
import Link from 'next/link';
import { Oops } from '@/components/app/Oops';
import { PlainBar } from '@/components/app/PlainBar';

export const metadata: Metadata = { title: 'Link expired · PepperBranch' };

/** A sign-in link that was already used, or is over an hour old (design/error.html). */
export default function LinkExpiredPage() {
  return (
    <>
      <PlainBar />
      <Oops
        icon="mail"
        title="This sign-in link has expired"
        actions={
          <Link className="btn primary" href="/sign-in">
            Email me a new link
          </Link>
        }
      >
        Each link works once, for one hour. We’ll send you a fresh one.
      </Oops>
    </>
  );
}
