'use server';

import { redirect } from 'next/navigation';
import { getInvite } from '@/lib/demo';
import { startSession } from '@/lib/session';

export type JoinState = { status: 'idle' } | { status: 'invalid'; email: string };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Sign in from an invite link, then land in the project.
 *
 * STAND-IN, like requestSignInLink: no email is sent, a valid address signs
 * you straight in. With Supabase, send the link with emailRedirectTo set to
 * the project, and add the member row once the link is opened.
 */
export async function joinWithEmail(code: string, _previous: JoinState, formData: FormData): Promise<JoinState> {
  const email = String(formData.get('email') ?? '').trim();
  if (!EMAIL.test(email)) return { status: 'invalid', email };
  const invite = getInvite(code);
  await startSession(email);
  redirect(invite && !invite.expired ? `/projects/${invite.project.id}` : '/projects');
}
