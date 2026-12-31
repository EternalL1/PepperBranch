'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { removeFiles } from '@/lib/removeFiles';
import { signedInClient } from '@/lib/supabase/signedIn';

export type NewProjectState = { status: 'idle' } | { status: 'invalid' } | { status: 'failed'; message: string; name: string; about: string };

/** New project: you become its owner, then land on it, ready to invite people. */
export async function createProject(_previous: NewProjectState, formData: FormData): Promise<NewProjectState> {
  const name = String(formData.get('name') ?? '').trim();
  const about = String(formData.get('about') ?? '').trim();
  if (!name) return { status: 'invalid' };
  const supabase = await signedInClient();
  const { data, error } = await supabase.rpc('create_project', { p_name: name, p_about: about });
  if (error) return { status: 'failed', message: 'The project couldn’t be made. Try again in a moment.', name, about };
  redirect(`/projects/${data as string}`);
}

/** Settings → who can merge. Returns false if it wasn't saved. */
export async function setMergePolicy(projectId: string, policy: 'anyone' | 'owner'): Promise<boolean> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('set_merge_policy', { p_project: projectId, p_policy: policy });
  return !error;
}

/**
 * The owner deletes a document, with its versions and everyone's drafts, then
 * the Word files only it used. Returns what went wrong, or null.
 */
export async function deleteDocument(projectId: string, documentId: string): Promise<string | null> {
  const supabase = await signedInClient();
  const { data, error } = await supabase.rpc('delete_document', { p_document: documentId });
  if (error) {
    console.error('Delete document failed:', error.message);
    if (error.code === '42501') return 'Only the project’s owner can delete a document.';
    return 'The document couldn’t be deleted. Reload the page and try again.';
  }
  const files = (data as string[] | null) ?? [];
  // The document is gone either way; a file left behind is only clutter.
  await removeFiles(supabase, files, 'a deleted document’s');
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
  const supabase = await signedInClient();
  const { data, error } = await supabase.rpc('empty_project', { p_project: projectId });
  if (error) {
    console.error('Emptying a project failed:', error.message);
    if (error.code === '42501') return 'Only the project’s owner can delete it.';
    return 'The project couldn’t be deleted. Reload the page and try again.';
  }
  const halfway = 'Its documents are deleted, but the project isn’t yet. Try again.';
  const files = (data as string[] | null) ?? [];
  if (!(await removeFiles(supabase, files, 'a deleted project’s'))) return halfway;
  const { error: deleteError } = await supabase.rpc('delete_project', { p_project: projectId });
  if (deleteError) {
    console.error('Delete project failed:', deleteError.message);
    return halfway;
  }
  revalidatePath('/projects');
  redirect('/projects?deleted=1');
}

/** The owner renames the project. Returns what went wrong, or null. */
export async function renameProject(projectId: string, name: string): Promise<string | null> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('rename_project', { p_project: projectId, p_name: name });
  if (error) return notDone('Rename project', error, 'The project couldn’t be renamed. Try again in a moment.');
  revalidatePath(`/projects/${projectId}`);
  return null;
}

/** The owner renames a document. Returns what went wrong, or null. */
export async function renameDocument(projectId: string, documentId: string, title: string): Promise<string | null> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('rename_document', { p_document: documentId, p_title: title });
  if (error) return notDone('Rename document', error, 'The document couldn’t be renamed. Try again in a moment.');
  revalidatePath(`/projects/${projectId}`);
  return null;
}

/** The owner turns off the invite link, for a new one. Returns what went wrong, or null. */
export async function newInvite(projectId: string): Promise<string | null> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('new_invite', { p_project: projectId });
  if (error) return notDone('New invite link', error, 'The link couldn’t be changed. Try again in a moment.');
  revalidatePath(`/projects/${projectId}`);
  return null;
}

/** The owner takes someone out of the project, and turns off its invite link. Returns what went wrong, or null. */
export async function removeMember(projectId: string, userId: string): Promise<string | null> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('remove_member', { p_project: projectId, p_user: userId });
  if (error) return notDone('Remove member', error, 'They couldn’t be removed. Reload the page and try again.');
  revalidatePath(`/projects/${projectId}`);
  return null;
}

/** The owner hands the project to another member, and becomes a member. Returns what went wrong, or null. */
export async function makeOwner(projectId: string, userId: string): Promise<string | null> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('make_owner', { p_project: projectId, p_user: userId });
  if (error) return notDone('Make owner', error, 'They couldn’t be made the owner. Reload the page and try again.');
  revalidatePath(`/projects/${projectId}`);
  return null;
}

/** Leave a project, then open your others. Returns only if something went wrong. */
export async function leaveProject(projectId: string): Promise<string | undefined> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('leave_project', { p_project: projectId });
  if (error) return notDone('Leave project', error, 'You couldn’t leave the project. Reload the page and try again.');
  revalidatePath('/projects');
  redirect('/projects');
}

function notDone(what: string, error: { code?: string; message: string }, message: string): string {
  console.error(`${what} failed:`, error.message);
  return error.code === '42501' ? 'Only the project’s owner can do that.' : message;
}
