'use server';

import { redirect } from 'next/navigation';
import { isSample } from '@/lib/sample';
import { createClient } from '@/lib/supabase/server';
import { importText } from '@/lib/versioning/importText';

export type NewDocumentResult = { error: 'title' | 'file' | 'failed'; message: string };

/** Uploads are read as text, and a server action takes at most 1 MB. */
const MAX_TEXT = 900 * 1024;

/**
 * Creates the document with its first main version, then opens it. The file's
 * text is converted here, on the server, so what's saved is always a
 * well-formed document whatever the browser sent.
 */
export async function createDocument(projectId: string, title: string, file: { name: string; text: string } | null): Promise<NewDocumentResult> {
  const name = title.trim();
  if (!name) return { error: 'title', message: 'Give the document a title.' };
  if (name.length > 200) return { error: 'title', message: 'Keep the title under 200 characters.' };
  if (isSample(projectId)) return { error: 'failed', message: 'Sample projects can’t be changed.' };

  let content: ReturnType<typeof importText> = [];
  if (file) {
    const kind = /\.md$/i.test(file.name) ? 'md' : /\.txt$/i.test(file.name) ? 'txt' : null;
    if (!kind) return { error: 'file', message: `${file.name} can’t be opened here. Save it as Markdown (.md) or plain text (.txt) and try again.` };
    if (file.text.length > MAX_TEXT) return { error: 'file', message: `${file.name} is too long to bring in.` };
    content = importText(file.text, kind);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_document', { p_project: projectId, p_title: name, p_content: content });
  if (error) {
    console.error('Create document failed:', error.message);
    return { error: 'failed', message: 'The document couldn’t be created. Try again in a moment.' };
  }
  redirect(`/projects/${projectId}/${data as string}`);
}
