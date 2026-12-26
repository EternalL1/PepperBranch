import { FILES, kindOf } from '@/lib/files';
import { createClient } from '@/lib/supabase/browser';

export const DOCX_TYPE = FILES.word.type;
/** The storage bucket refuses anything larger. Excel files too. */
export const MAX_DOCX = 10 * 1024 * 1024;

/**
 * Puts a Word or Excel file in the project's folder in storage, straight from
 * the browser (a server action takes at most 1 MB). Storage only lets members
 * of the project add to its folder. Returns the file's path, or null.
 */
export async function uploadFile(projectId: string, file: File): Promise<string | null> {
  const { ext, type } = FILES[kindOf(file.name) ?? 'word'];
  const path = `${projectId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await createClient().storage.from('files').upload(path, file, { contentType: type, upsert: false });
  if (error) {
    console.error('Upload failed:', error.message);
    return null;
  }
  return path;
}
