import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthCard } from '../../sign-in/SignInScreen';
import { Confirm, SigningIn } from './Confirm';

export const metadata: Metadata = { title: 'Signing in · vDocs', robots: { index: false } };

/** Where links in emails land (confirm an address, reset a password), then on to ?next=. */
export default function ConfirmPage() {
  return (
    <AuthCard>
      <Suspense fallback={<SigningIn />}>
        <Confirm />
      </Suspense>
    </AuthCard>
  );
}
