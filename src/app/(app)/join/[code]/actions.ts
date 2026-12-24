'use server';

import { redirect } from 'next/navigation';
import { getInvite, isSample } from '@/lib/data';
import { startSession } from '@/lib/session';
import { hasSupabase } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export type JoinState = { status: 'idle' } | { status: 'invalid'; email: string };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Stand-in only (no Supabase): a valid address signs you straight in and joins. */
export async function joinWithEmail(code: string, _previous: JoinState, formData: FormData): Promise<JoinState> {
  const email = String(formData.get('email') ?? '').trim();
  if (!EMAIL.test(email)) return { status: 'invalid', email };
  const invite = await getInvite(code);
  await startSession(email);
  redirect(invite && !invite.expired ? `/projects/${invite.project.id}` : '/projects');
}

/** Signed in: become a member (you keep your colour if you already are one), then open the project. Returns only if that failed. */
export async function joinProject(code: string): Promise<{ error: string }> {
  const invite = await getInvite(code);
  if (!invite) return { error: 'This invite doesn’t work any more. Ask for a new link.' };
  if (hasSupabase && !isSample(invite.project.id)) {
    const supabase = await createClient();
    const { error } = await supabase.rpc('join_project', { p_code: code });
    if (error) {
      console.error('Join failed:', error.message);
      if (error.code === '22023') return { error: `This invite has expired. Ask ${invite.from.name} for a new link.` };
      if (error.code === '42501') return { error: 'You’re signed out. Sign in, then open the invite link again.' };
      return { error: 'You couldn’t be added to the project. Try again in a moment.' };
    }
  }
  redirect(`/projects/${invite.project.id}`);
}
