'use server';

import { redirect } from 'next/navigation';
import { isSample } from '@/lib/sample';
import { createClient } from '@/lib/supabase/server';
import { parseDoc } from '@/lib/versioning/validate';

export type StartDraftResult = { error: 'name' | 'failed'; message: string };

/** Starts your own draft of the document from its newest main version, then opens it. */
export async function startDraft(projectId: string, documentId: string, name: string): Promise<StartDraftResult> {
  const n = name.trim();
  if (!n) return { error: 'name', message: 'Say what you’ll work on, in a few words.' };
  if (n.length > 120) return { error: 'name', message: 'Keep it under 120 characters.' };
  if (isSample(documentId)) return { error: 'failed', message: 'Sample documents can’t be changed.' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('start_draft', { p_document: documentId, p_name: n });
  if (error) {
    console.error('Start draft failed:', error.message);
    return { error: 'failed', message: 'The draft couldn’t be started. Try again in a moment.' };
  }
  redirect(`/projects/${projectId}/${documentId}/write/${data as string}`);
}

/** Autosave. Returns false if it wasn't saved. */
export async function saveDraft(draftId: string, content: unknown): Promise<boolean> {
  const doc = parseDoc(content);
  if (!doc || isSample(draftId)) return false;
  const supabase = await createClient();
  const { error } = await supabase.rpc('save_draft', { p_draft: draftId, p_content: doc });
  if (error) console.error('Autosave failed:', error.message);
  return !error;
}

export type SavedVersion = { id: string; note: string } | { error: string };

/** "Save version": what's on the page now, with a short note. */
export async function saveVersion(draftId: string, content: unknown, note: string): Promise<SavedVersion> {
  const doc = parseDoc(content);
  const n = note.trim();
  if (!n) return { error: 'Add a short note first.' };
  if (n.length > 200) return { error: 'Keep the note under 200 characters.' };
  if (!doc || isSample(draftId)) return { error: 'This draft couldn’t be read. Reload the page and try again.' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('save_draft_version', { p_draft: draftId, p_content: doc, p_note: n });
  if (error) {
    console.error('Save version failed:', error.message);
    return { error: 'The version couldn’t be saved. Try again in a moment.' };
  }
  return { id: data as string, note: n };
}
