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

/** Signed in: become a member (you keep your colour if you already are one), then open the project. */
export async function joinProject(code: string) {
  const invite = await getInvite(code);
  if (!invite) redirect('/projects');
  if (hasSupabase && !isSample(invite.project.id)) {
    const supabase = await createClient();
    const { error } = await supabase.rpc('join_project', { p_code: code });
    if (error) {
      console.error('Join failed:', error.message);
      redirect(`/join/${encodeURIComponent(code)}`);
    }
  }
  redirect(`/projects/${invite.project.id}`);
}
