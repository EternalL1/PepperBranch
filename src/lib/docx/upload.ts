import { createClient } from '@/lib/supabase/browser';

export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** The storage bucket refuses anything larger. */
export const MAX_DOCX = 10 * 1024 * 1024;

/**
 * Puts a Word file in the project's folder in storage, straight from the
 * browser (a server action takes at most 1 MB). Storage only lets members of
 * the project add to its folder. Returns the file's path, or null.
 */
export async function uploadDocx(projectId: string, file: File): Promise<string | null> {
  const path = `${projectId}/${crypto.randomUUID()}.docx`;
  const { error } = await createClient().storage.from('files').upload(path, file, { contentType: DOCX_TYPE, upsert: false });
  if (error) {
    console.error('Upload failed:', error.message);
    return null;
  }
  return path;
}
