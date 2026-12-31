import type { SupabaseClient } from '@supabase/supabase-js';

/** The limit itself is project_full() in the database (20270109000000_storage_and_owner.sql): change both together. */
export const PROJECT_FULL = 'This project has used its 50 MB of file space. Delete a draft or document nobody needs, then try again.';

/** After storage refused a file: whether that's because the project's files reached the limit. */
export async function isProjectFull(supabase: SupabaseClient, projectId: string): Promise<boolean> {
  const { data } = await supabase.rpc('project_full', { p_project: projectId });
  return data === true;
}
