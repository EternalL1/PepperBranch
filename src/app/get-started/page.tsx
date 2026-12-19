import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RedirectIfSignedIn } from '../sign-in/RedirectIfSignedIn';
import { SignInScreen } from '../sign-in/SignInScreen';

export const metadata: Metadata = { title: 'Start writing · PepperBranch' };

// "Start writing" on the landing page: make an account (or continue with Google).
export default function GetStartedPage() {
  return (
    <>
      {/* Already signed in: go straight to your projects. */}
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      {/* Suspense: the screen reads ?next= (where to go after). */}
      <Suspense fallback={null}>
        <SignInScreen heading="Start writing" mode="sign-up" />
      </Suspense>
    </>
  );
}
