import type { Metadata } from 'next';
import Link from 'next/link';
import { ForgetWordFiles } from '../ForgetWordFiles';

export const metadata: Metadata = { title: 'Account deleted · vDocs' };

/** After Profile → Delete account. */
export default function AccountDeletedPage() {
  return (
    <main className="-mb-16 min-h-svh max-w-[640px]! items-center justify-center gap-0! py-10! text-center">
      <ForgetWordFiles unsaved />
      <div role="status">
        <h1 className="text-[clamp(32px,6vw,46px)]! tracking-[-0.03em]!">Your account is deleted.</h1>
        <p className="lede mt-4! text-[clamp(16px,2.4vw,19px)] leading-normal">Thank you for writing with vDocs.</p>
      </div>
      <Link className="btn mt-10 min-w-28" href="/">
        Go to the home page
      </Link>
    </main>
  );
}
