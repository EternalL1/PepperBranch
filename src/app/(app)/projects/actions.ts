'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type NewProjectState = { status: 'idle' } | { status: 'invalid' } | { status: 'failed'; message: string };

/** New project: you become its owner, then land on it, ready to invite people. */
export async function createProject(_previous: NewProjectState, formData: FormData): Promise<NewProjectState> {
  const name = String(formData.get('name') ?? '').trim();
  const about = String(formData.get('about') ?? '').trim();
  if (!name) return { status: 'invalid' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_project', { p_name: name, p_about: about });
  if (error) return { status: 'failed', message: 'The project couldn’t be made. Try again in a moment.' };
  redirect(`/projects/${data as string}`);
}

/** Settings → who can merge. Returns false if it wasn't saved. */
export async function setMergePolicy(projectId: string, policy: 'anyone' | 'owner'): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_merge_policy', { p_project: projectId, p_policy: policy });
  return !error;
}
