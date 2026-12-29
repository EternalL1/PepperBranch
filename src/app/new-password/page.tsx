import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getSignedInEmail } from '@/lib/session';
import { hasSupabase } from '@/lib/supabase/config';
import { NewPassword } from './NewPassword';

export const metadata: Metadata = { title: 'Set a new password · vDocs', robots: { index: false } };

/** Where the reset email's link ends up, by way of /auth/confirm, which signs you in. */
export default function NewPasswordPage() {
  if (!hasSupabase) notFound(); // The stand-in has no passwords.
  return (
    <Suspense fallback={null}>
      <Load />
    </Suspense>
  );
}

async function Load() {
  const email = await getSignedInEmail();
  if (!email) redirect('/link-expired');
  return <NewPassword email={email} />;
}
