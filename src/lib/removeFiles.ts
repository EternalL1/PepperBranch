import type { createClient } from '@/lib/supabase/server';

/** Removes files from storage, and notes any left behind. Returns false if storage couldn't be asked. */
export async function removeFiles(supabase: Awaited<ReturnType<typeof createClient>>, files: string[], whose: string): Promise<boolean> {
  let removed = 0;
  // Storage takes at most 1,000 names at a time.
  for (let i = 0; i < files.length; i += 1000) {
    const { data, error } = await supabase.storage.from('files').remove(files.slice(i, i + 1000));
    if (error) {
      console.error(`Removing ${whose} files failed:`, error.message);
      return false;
    }
    removed += data?.length ?? 0;
  }
  if (removed < files.length) console.error(`Only ${removed} of ${whose} ${files.length} files were removed.`);
  return true;
}
