import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Where signing in lands: your project if you have exactly one, since a list
 * of one is only an extra click. Otherwise Your projects, to start one or
 * choose. If the look-up fails, Your projects too: signing in still works.
 */
export async function homePath(supabase: SupabaseClient): Promise<string> {
  const { data } = await supabase.from('projects').select('id').limit(2);
  return data?.length === 1 ? `/projects/${data[0].id}` : '/projects';
}
