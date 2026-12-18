import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RedirectIfSignedIn } from '../sign-in/RedirectIfSignedIn';
import { SignInScreen } from '../sign-in/SignInScreen';

export const metadata: Metadata = { title: 'Start writing · PepperBranch' };

// "Start writing" on the landing page: the sign-in flow under a welcoming
// heading, since the first sign-in creates the account.
export default function GetStartedPage() {
  return (
    <>
      {/* Already signed in: go straight to your projects. */}
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <SignInScreen heading="Start writing" />
    </>
  );
}
