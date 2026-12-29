import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { hasSupabase } from '@/lib/supabase/config';
import { ForgotPassword } from './ForgotPassword';

export const metadata: Metadata = { title: 'Forgot your password? · vDocs', robots: { index: false } };

export default function ForgotPasswordPage() {
  if (!hasSupabase) notFound(); // The stand-in has no passwords.
  return <ForgotPassword />;
}
