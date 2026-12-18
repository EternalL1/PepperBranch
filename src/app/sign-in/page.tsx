import type { Metadata } from 'next';
import { SignInScreen } from './SignInScreen';

export const metadata: Metadata = { title: 'Sign in · PepperBranch' };

// "Sign in" on the landing page. Same flow as /get-started: the account is
// created the first time someone signs in.
export default function SignInPage() {
  return <SignInScreen heading="Sign in" />;
}
