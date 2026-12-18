import type { Metadata } from 'next';
import { SignInScreen } from '../sign-in/SignInScreen';

export const metadata: Metadata = { title: 'Start writing · PepperBranch' };

// "Start writing" on the landing page: the sign-in flow under a welcoming
// heading, since the first sign-in creates the account.
export default function GetStartedPage() {
  return <SignInScreen heading="Start writing" />;
}
