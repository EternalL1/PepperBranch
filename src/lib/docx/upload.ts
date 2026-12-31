import { SIGN_IN_AGAIN } from '@/lib/attempt';
import { FILES, kindOf } from '@/lib/files';
import { PROJECT_FULL, isProjectFull } from '@/lib/projectFull';
import { createClient } from '@/lib/supabase/browser';

export const DOCX_TYPE = FILES.word.type;
/** The storage bucket refuses anything larger. Excel files too. */
export const MAX_DOCX = 10 * 1024 * 1024;

/**
 * Puts a Word or Excel file in the project's folder in storage, straight from
 * the browser (a server action takes at most 1 MB). Storage only lets members
 * of the project add to its folder. Returns the file's path, or what went wrong.
 */
export async function uploadFile(projectId: string, file: File): Promise<{ path: string } | { error: string }> {
  const { ext, type } = FILES[kindOf(file.name) ?? 'word'];
  const path = `${projectId}/${crypto.randomUUID()}.${ext}`;
  const supabase = createClient();
  const { error } = await supabase.storage.from('files').upload(path, file, { contentType: type, upsert: false });
  if (error) {
    console.error('Upload failed:', error.message);
    const { data } = await supabase.auth.getSession();
    if (data.session && (await isProjectFull(supabase, projectId))) return { error: PROJECT_FULL };
    return { error: data.session ? `${file.name} couldn’t be uploaded. Check your connection and try again.` : SIGN_IN_AGAIN };
  }
  return { path };
}
