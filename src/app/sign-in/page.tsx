import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RedirectIfSignedIn } from './RedirectIfSignedIn';
import { SignInScreen } from './SignInScreen';

export const metadata: Metadata = { title: 'Sign in · PepperBranch' };

// "Sign in" on the landing page. /get-started is the same card for making an account.
export default function SignInPage() {
  return (
    <>
      {/* Already signed in: go straight to your projects. */}
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      {/* Suspense: the screen reads ?next= (where to go after). */}
      <Suspense fallback={null}>
        <SignInScreen heading="Sign in" mode="sign-in" />
      </Suspense>
    </>
  );
}
