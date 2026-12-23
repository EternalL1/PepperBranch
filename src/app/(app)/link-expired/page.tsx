import type { Metadata } from 'next';
import Link from 'next/link';
import { Oops } from '@/components/app/Oops';
import { PlainBar } from '@/components/app/PlainBar';

export const metadata: Metadata = { title: 'Link expired · vDocs' };

/** A link from an email that was already used, is over an hour old, or was replaced by a newer one (design/error.html). */
export default function LinkExpiredPage() {
  return (
    <>
      <PlainBar />
      <Oops
        icon="mail"
        title="This link no longer works"
        actions={
          <Link className="btn primary" href="/forgot-password">
            Email me a new link
          </Link>
        }
      >
        Each link works once, for one hour, and asking for a new one cancels the last. If you have more than one email from us, open the newest.
      </Oops>
    </>
  );
}
