import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RedirectIfSignedIn } from './RedirectIfSignedIn';
import { SignInScreen } from './SignInScreen';

export const metadata: Metadata = { title: 'Sign in · PepperBranch' };

// "Sign in" on the landing page. Same flow as /get-started: the account is
// created the first time someone signs in.
export default function SignInPage() {
  return (
    <>
      {/* Already signed in: go straight to your projects. */}
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <SignInScreen heading="Sign in" />
    </>
  );
}
