import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DraftView } from '@/lib/data';
import { isProjectFull } from '@/lib/projectFull';
import type { Doc } from '@/lib/versioning/types';
import { DOCX_TYPE } from './upload';
import { type Source, buildDocx } from './write';

/**
 * Builds and stores the Word file for a draft's merged text: the main
 * document's file, with the draft's paragraphs from its own files. `file` is
 * its path, or null when the main document has none to build from. `failed`
 * means it should have one but couldn't be made: don't save the version, or
 * the paper would quietly lose its Word file. `full` means the project has no room for it.
 */
export async function storeMergedFile(supabase: SupabaseClient, projectId: string, view: DraftView, merged: Doc): Promise<{ file: string | null } | { failed: 'file' | 'full' }> {
  if (!view.main.file) return { file: null };
  // The draft's own files, newest first, and the one it started from.
  const files = () => supabase.from('versions').select('id, content, file').not('file', 'is', null);
  const [drafts, started] = await Promise.all([
    files().eq('draft_id', view.draft.id).order('created_at', { ascending: false }).limit(5),
    files().eq('id', view.base.id).limit(1),
  ]);
  if (drafts.error || started.error) {
    console.error('Loading the draft’s files failed:', (drafts.error ?? started.error)!.message);
    return { failed: 'file' };
  }
  const load = async (file: string, content: Doc): Promise<Source | null> => {
    const { data } = await supabase.storage.from('files').download(file);
    return data ? { bytes: new Uint8Array(await data.arrayBuffer()), content } : null;
  };
  const rows = [...drafts.data, ...started.data.filter((b) => !drafts.data.some((d) => d.id === b.id))];
  const [main, ...others] = await Promise.all([load(view.main.file, view.main.content), ...rows.map((r) => load(r.file as string, r.content as Doc))]);
  // Without one of the draft's files, its formatting and pictures would be missing from the result.
  if (!main || others.some((s) => !s)) {
    console.error('Building the merged file failed: a file couldn’t be downloaded.');
    return { failed: 'file' };
  }
  const bytes = buildDocx(main, others as Source[], merged, others[rows.findIndex((r) => r.id === view.base.id)] ?? undefined);
  if (!bytes) {
    console.error('The merged file couldn’t be built: a file doesn’t match its version, or a table was given new text.');
    return { failed: 'file' };
  }
  const path = `${projectId}/${crypto.randomUUID()}.docx`;
  const { error: upError } = await supabase.storage.from('files').upload(path, new Blob([bytes as BlobPart], { type: DOCX_TYPE }), { contentType: DOCX_TYPE, upsert: false });
  if (upError) {
    console.error('Saving the merged file failed:', upError.message);
    return { failed: (await isProjectFull(supabase, projectId)) ? 'full' : 'file' };
  }
  return { file: path };
}
