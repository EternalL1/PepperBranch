'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type NewProjectState = { status: 'idle' } | { status: 'invalid' } | { status: 'failed'; message: string };

/** New project: you become its owner, then land on it, ready to invite people. */
export async function createProject(_previous: NewProjectState, formData: FormData): Promise<NewProjectState> {
  const name = String(formData.get('name') ?? '').trim();
  const about = String(formData.get('about') ?? '').trim();
  if (!name) return { status: 'invalid' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_project', { p_name: name, p_about: about });
  if (error) return { status: 'failed', message: 'The project couldn’t be made. Try again in a moment.' };
  redirect(`/projects/${data as string}`);
}

/** Settings → who can merge. Returns false if it wasn't saved. */
export async function setMergePolicy(projectId: string, policy: 'anyone' | 'owner'): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_merge_policy', { p_project: projectId, p_policy: policy });
  return !error;
}

/**
 * The owner deletes a document, with its versions and everyone's drafts, then
 * the Word files only it used. Returns what went wrong, or null.
 */
export async function deleteDocument(projectId: string, documentId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('delete_document', { p_document: documentId });
  if (error) {
    console.error('Delete document failed:', error.message);
    if (error.code === '42501') return 'Only the project’s owner can delete a document.';
    return 'The document couldn’t be deleted. Reload the page and try again.';
  }
  const files = (data as string[] | null) ?? [];
  if (files.length) {
    // The document is gone either way; a file left behind is only clutter.
    const { data: removed, error: removeError } = await supabase.storage.from('files').remove(files);
    if (removeError) console.error('Removing a deleted document’s files failed:', removeError.message);
    else if ((removed?.length ?? 0) < files.length) console.error(`Only ${removed?.length ?? 0} of a deleted document’s ${files.length} files were removed.`);
  }
  revalidatePath(`/projects/${projectId}`);
  return null;
}

/**
 * The owner deletes the project: its documents, then their files, then the
 * project, and opens your projects. In that order because only a project's
 * owner may remove its files. Returns only if something went wrong; trying
 * again picks up where it stopped.
 */
export async function deleteProject(projectId: string): Promise<string | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('empty_project', { p_project: projectId });
  if (error) {
    console.error('Emptying a project failed:', error.message);
    if (error.code === '42501') return 'Only the project’s owner can delete it.';
    return 'The project couldn’t be deleted. Reload the page and try again.';
  }
  const halfway = 'Its documents are deleted, but the project isn’t yet. Try again.';
  const files = (data as string[] | null) ?? [];
  // Storage takes at most 1,000 names at a time.
  for (let i = 0; i < files.length; i += 1000) {
    const { error: removeError } = await supabase.storage.from('files').remove(files.slice(i, i + 1000));
    if (removeError) {
      console.error('Removing a deleted project’s files failed:', removeError.message);
      return halfway;
    }
  }
  const { error: deleteError } = await supabase.rpc('delete_project', { p_project: projectId });
  if (deleteError) {
    console.error('Delete project failed:', deleteError.message);
    return halfway;
  }
  revalidatePath('/projects');
  redirect('/projects?deleted=1');
}
