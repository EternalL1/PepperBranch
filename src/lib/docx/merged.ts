import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DraftView } from '@/lib/data';
import type { Doc } from '@/lib/versioning/types';
import { DOCX_TYPE } from './upload';
import { type Source, buildDocx } from './write';

/**
 * Builds and stores the Word file for a draft's merged text: the main
 * document's file, with the draft's paragraphs from its own files. Returns its
 * path, or null when there's nothing to build from (the main document has no
 * file) or the files can't be matched up; the version is then saved without one.
 */
export async function storeMergedFile(supabase: SupabaseClient, projectId: string, view: DraftView, merged: Doc): Promise<string | null> {
  if (!view.main.file) return null;
  // The draft's own files, newest first, and the one it started from.
  const { data: rows, error } = await supabase
    .from('versions')
    .select('id, content, file, created_at')
    .or(`draft_id.eq.${view.draft.id},id.eq.${view.base.id}`)
    .not('file', 'is', null)
    .order('created_at', { ascending: false })
    .limit(6);
  if (error) {
    console.error('Loading the draft’s files failed:', error.message);
    return null;
  }
  const load = async (file: string, content: Doc): Promise<Source | null> => {
    const { data } = await supabase.storage.from('files').download(file);
    return data ? { bytes: new Uint8Array(await data.arrayBuffer()), content } : null;
  };
  const [main, ...others] = await Promise.all([load(view.main.file, view.main.content), ...(rows ?? []).map((r) => load(r.file as string, r.content as Doc))]);
  if (!main) return null;
  const bytes = buildDocx(main, others.filter((s): s is Source => !!s), merged);
  if (!bytes) {
    console.error('The merged file couldn’t be built: a file doesn’t match its version.');
    return null;
  }
  const path = `${projectId}/${crypto.randomUUID()}.docx`;
  const { error: upError } = await supabase.storage.from('files').upload(path, new Blob([bytes as BlobPart], { type: DOCX_TYPE }), { contentType: DOCX_TYPE, upsert: false });
  if (upError) {
    console.error('Saving the merged file failed:', upError.message);
    return null;
  }
  return path;
}
