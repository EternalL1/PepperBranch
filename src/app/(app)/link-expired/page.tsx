import type { Metadata } from 'next';
import Link from 'next/link';
import { Oops } from '@/components/app/Oops';
import { PlainBar } from '@/components/app/PlainBar';

export const metadata: Metadata = { title: 'Link expired · vDocs' };

/** A link from an email that was already used, or is over an hour old (design/error.html). */
export default function LinkExpiredPage() {
  return (
    <>
      <PlainBar />
      <Oops
        icon="mail"
        title="This link has expired"
        actions={
          <Link className="btn primary" href="/forgot-password">
            Email me a new link
          </Link>
        }
      >
        Each link works once, for one hour. We can send you a fresh one to set a new password.
      </Oops>
    </>
  );
}
