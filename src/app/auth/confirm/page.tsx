import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Confirm } from './Confirm';

export const metadata: Metadata = { title: 'Signing in · vDocs' };

/** Where links in emails land (confirm an address, reset a password), then on to ?next=. */
export default function ConfirmPage() {
  return (
    <main className="flex min-h-svh items-center justify-center px-6 text-muted">
      <Suspense fallback={<p role="status">Signing you in…</p>}>
        <Confirm />
      </Suspense>
    </main>
  );
}
