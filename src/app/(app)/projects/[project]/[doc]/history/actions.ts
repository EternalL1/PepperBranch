'use server';

import { signedInClient } from '@/lib/supabase/signedIn';

export type RestoreResult = { number: number } | { error: string };

/** Saves an older main version's text as the newest main version. */
export async function restoreVersion(versionId: string): Promise<RestoreResult> {
  const supabase = await signedInClient();
  const { data, error } = await supabase.rpc('restore_version', { p_version: versionId });
  if (error) {
    console.error('Restore failed:', error.message);
    return { error: error.code === '42501' || error.code === '22023' ? error.message : 'The version couldn’t be restored. Try again in a moment.' };
  }
  return { number: data as number };
}
