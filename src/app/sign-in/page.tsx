import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ForgetWordFiles } from '@/app/(app)/signed-out/ForgetWordFiles';
import { RedirectIfSignedIn } from './RedirectIfSignedIn';
import { SignInScreen } from './SignInScreen';

export const metadata: Metadata = { title: 'Sign in · vDocs', alternates: { canonical: '/sign-in' } };

// "Sign in" on the landing page. /get-started is the same card for making an account.
export default function SignInPage() {
  return (
    <>
      <ForgetWordFiles />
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
