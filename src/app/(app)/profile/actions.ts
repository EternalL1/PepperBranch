'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { disconnect } from '@/lib/google';
import { removeFiles } from '@/lib/removeFiles';
import { endSession } from '@/lib/session';
import { hasSupabase } from '@/lib/supabase/config';
import { signedInClient } from '@/lib/supabase/signedIn';
import { getClaimedUser } from '@/lib/supabase/user';

/** Saves your name. Returns false if it couldn't be saved. Without Supabase there's nowhere to save it, so it just says yes. */
export async function saveName(name: string): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) return false;
  if (!hasSupabase) return true;
  const supabase = await signedInClient();
  const user = (await getClaimedUser(supabase))!;
  const { error } = await supabase.from('profiles').update({ name: trimmed }).eq('id', user.id);
  if (error) return false;
  revalidatePath('/', 'layout');
  return true;
}

/**
 * Deletes your account: your unmerged drafts, then their files, then you. In
 * that order because only you may remove your files. What you merged stays in
 * your groups' history, without your name. Returns only if something went
 * wrong; trying again picks up where it stopped.
 */
export async function deleteAccount(): Promise<string | undefined> {
  const supabase = await signedInClient();
  const failed = 'Your account couldn’t be deleted. Try again in a moment.';
  const { data, error } = await supabase.rpc('empty_account');
  if (error) {
    console.error('Emptying an account failed:', error.message);
    return error.code === '22023' ? 'You still own a project. Make someone else its owner or delete it first, then your account.' : failed;
  }
  if (!(await removeFiles(supabase, (data as string[] | null) ?? [], 'a deleted account’s'))) return failed;
  // Google forgets vDocs too; the database would only forget the token.
  await disconnect(supabase);
  const { error: deleteError } = await supabase.rpc('delete_account');
  if (deleteError) {
    console.error('Delete account failed:', deleteError.message);
    return failed;
  }
  await endSession();
  redirect('/signed-out/deleted');
}
