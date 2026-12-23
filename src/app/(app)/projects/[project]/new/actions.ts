'use server';

import { redirect } from 'next/navigation';
import { isSample } from '@/lib/sample';
import { DocxError, docxMessage, readDocx } from '@/lib/docx/read';
import { createClient } from '@/lib/supabase/server';
import { importText } from '@/lib/versioning/importText';

export type NewDocumentResult = { error: 'title' | 'file' | 'failed'; message: string };

/** Uploads are read as text, and a server action takes at most 1 MB. */
const MAX_TEXT = 900 * 1024;

/**
 * Creates the document with its first main version, then opens it. A blank one
 * opens as your first draft, ready to type in. The file's
 * text is converted here, on the server, so what's saved is always a
 * well-formed document whatever the browser sent.
 */
export async function createDocument(
  projectId: string,
  title: string,
  file: { name: string; text: string } | { name: string; path: string } | null,
): Promise<NewDocumentResult> {
  const name = title.trim();
  if (!name) return { error: 'title', message: 'Give the document a title.' };
  if (name.length > 200) return { error: 'title', message: 'Keep the title under 200 characters.' };
  if (isSample(projectId)) return { error: 'failed', message: 'Sample projects can’t be changed.' };

  const supabase = await createClient();
  let content: ReturnType<typeof importText> = [];
  let path: string | null = null;
  if (file && 'path' in file) {
    // A Word file the browser put in storage: read it back as this person, so it must be one they may see.
    if (!file.path.startsWith(`${projectId}/`)) return { error: 'file', message: 'That file isn’t in this project.' };
    const { data, error } = await supabase.storage.from('files').download(file.path);
    if (error || !data) {
      console.error('Reading the upload failed:', error?.message);
      return { error: 'file', message: `${file.name} couldn’t be read. Try uploading it again.` };
    }
    try {
      content = readDocx(new Uint8Array(await data.arrayBuffer()));
    } catch (e) {
      if (!(e instanceof DocxError)) throw e;
      return { error: 'file', message: docxMessage(file.name, e) };
    }
    path = file.path;
  } else if (file) {
    const kind = /\.md$/i.test(file.name) ? 'md' : /\.txt$/i.test(file.name) ? 'txt' : null;
    if (!kind) return { error: 'file', message: `${file.name} can’t be opened here. Save it as Markdown (.md) or plain text (.txt) and try again.` };
    if (file.text.length > MAX_TEXT) return { error: 'file', message: `${file.name} is too long to bring in.` };
    content = importText(file.text, kind);
  }

  const { data, error } = await supabase.rpc('create_document', { p_project: projectId, p_title: name, p_content: content, p_file: path });
  if (error) {
    console.error('Create document failed:', error.message);
    return { error: 'failed', message: 'The document couldn’t be created. Try again in a moment.' };
  }
  const documentHref = `/projects/${projectId}/${data as string}`;
  if (file) redirect(documentHref);
  const { data: draft, error: draftError } = await supabase.rpc('start_draft', { p_document: data, p_name: 'First draft' });
  // The document is there either way; its page has New draft.
  if (draftError) console.error('Starting the first draft failed:', draftError.message);
  redirect(draftError ? documentHref : `${documentHref}/write/${draft as string}`);
}
