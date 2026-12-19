'use server';

import { revalidatePath } from 'next/cache';
import { hasSupabase } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

/** Saves your name. Returns false if it couldn't be saved. Without Supabase there's nowhere to save it, so it just says yes. */
export async function saveName(name: string): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) return false;
  if (!hasSupabase) return true;
  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return false;
  const { error } = await supabase.from('profiles').update({ name: trimmed }).eq('id', user.user.id);
  if (error) return false;
  revalidatePath('/', 'layout');
  return true;
}
