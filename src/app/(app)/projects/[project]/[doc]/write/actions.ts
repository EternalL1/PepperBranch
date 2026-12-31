'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { storeMergedFile } from '@/lib/docx/merged';
import { keepPictures } from '@/lib/docx/pictures';
import { markNotes } from '@/lib/docx/write';
import { DocxError, docxMessage, readDocxLike } from '@/lib/docx/read';
import { getDraftView, getMyDraft } from '@/lib/data';
import { createHash } from 'node:crypto';
import { rebuild } from '@/lib/docx/parts';
import { FILES, kindOf } from '@/lib/files';
import { PROJECT_FULL, isProjectFull } from '@/lib/projectFull';
import { diffSheets } from '@/lib/xlsx/diff';
import { matchSheets } from '@/lib/xlsx/match';
import { XlsxError, readXlsx, xlsxMessage } from '@/lib/xlsx/read';
import { DOCX_TYPE, MAX_DOCX } from '@/lib/docx/upload';
import { GoogleError, disconnect, exportGoogleDoc, googleMessage } from '@/lib/google';
import { removeFiles } from '@/lib/removeFiles';
import { isSample } from '@/lib/sample';
import type { createClient } from '@/lib/supabase/server';
import { signedInClient } from '@/lib/supabase/signedIn';
import { matchIds } from '@/lib/versioning/match';
import { parseChoices, previewMerge, settle } from '@/lib/versioning/review';
import { type Doc, sameBlock } from '@/lib/versioning/types';
import { parseDoc } from '@/lib/versioning/validate';

export type StartDraftResult = { error: 'name' | 'failed'; message: string };

/** Starts your own draft of the document from its newest main version, then opens it. */
export async function startDraft(projectId: string, documentId: string, name: string): Promise<StartDraftResult> {
  const n = name.trim();
  if (!n) return { error: 'name', message: 'Say what you’ll work on, in a few words.' };
  if (n.length > 120) return { error: 'name', message: 'Keep it under 120 characters.' };
  if (isSample(documentId)) return { error: 'failed', message: 'The practice document can’t be changed.' };
  const supabase = await signedInClient();
  const { data, error } = await supabase.rpc('start_draft', { p_document: documentId, p_name: n });
  if (error) {
    console.error('Start draft failed:', error.message);
    return { error: 'failed', message: 'The draft couldn’t be started. Try again in a moment.' };
  }
  redirect(`/projects/${projectId}/${documentId}/write/${data as string}`);
}

/**
 * Which draft a save started from: every rev it could be at now, as a save
 * whose reply was lost may have worked. `rev` is what this save makes it.
 */
export type SaveStep = { from: string[]; rev: string };
/** 'changed': the draft was changed somewhere else since, so nothing was saved over it. */
export type Saved = 'saved' | 'changed' | 'failed';

/** Autosave. */
export async function saveDraft(draftId: string, content: unknown, { from, rev }: SaveStep): Promise<Saved> {
  const doc = parseDoc(content);
  if (!doc || isSample(draftId)) return 'failed';
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('save_draft', { p_draft: draftId, p_content: doc, p_from: from, p_rev: rev });
  if (!error) return 'saved';
  if (error.code === '40001') return 'changed';
  console.error('Autosave failed:', error.message);
  return 'failed';
}

export type SavedVersion = { id: string; note: string } | { error: string; changed?: true };

/** "Name this version": what's on the page now, with a short note. */
export async function saveVersion(draftId: string, content: unknown, note: string, { from, rev }: SaveStep): Promise<SavedVersion> {
  const doc = parseDoc(content);
  const n = note.trim();
  if (!n) return { error: 'Add a short note first.' };
  if (n.length > 200) return { error: 'Keep the note under 200 characters.' };
  if (!doc || isSample(draftId)) return { error: 'This draft couldn’t be read. Reload the page and try again.' };
  const supabase = await signedInClient();
  const { data, error } = await supabase.rpc('save_draft_version', { p_draft: draftId, p_content: doc, p_note: n, p_from: from, p_rev: rev });
  if (error) {
    if (error.code === '40001') return { error: 'This draft changed somewhere else, so this version wasn’t saved.', changed: true };
    console.error('Save version failed:', error.message);
    return { error: 'The version couldn’t be saved. Try again in a moment.' };
  }
  return { id: data as string, note: n };
}

export type ReviewResult = { error: string; /** The draft changed somewhere else, so the page should show how it is now. */ changed?: true };

const draftHref = (projectId: string, documentId: string, draftId: string) => `/projects/${projectId}/${documentId}/write/${draftId}`;

/** Submit your draft for the owner's review. It's locked until they decide. */
export async function submitDraft(projectId: string, documentId: string, draftId: string): Promise<ReviewResult> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('submit_draft', { p_draft: draftId });
  if (error) {
    console.error('Submit failed:', error.message);
    return { error: error.code === '22023' ? error.message : 'The draft couldn’t be submitted. Try again in a moment.' };
  }
  revalidatePath(`/projects/${projectId}/${documentId}`);
  redirect(`${draftHref(projectId, documentId, draftId)}/changes`);
}

/** Take your draft back from review to keep writing. */
export async function withdrawDraft(projectId: string, documentId: string, draftId: string): Promise<ReviewResult> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('withdraw_draft', { p_draft: draftId });
  if (error) {
    console.error('Withdraw failed:', error.message);
    return { error: 'The draft couldn’t be withdrawn. Reload the page and try again.' };
  }
  redirect(draftHref(projectId, documentId, draftId));
}

/** Rename your draft, while you can still change it. Returns what went wrong, or null. */
export async function renameDraft(projectId: string, documentId: string, draftId: string, name: string): Promise<string | null> {
  const supabase = await signedInClient();
  const { error } = await supabase.rpc('rename_draft', { p_draft: draftId, p_name: name });
  if (error) {
    console.error('Rename draft failed:', error.message);
    return 'The draft couldn’t be renamed. Reload the page and try again.';
  }
  revalidatePath(draftHref(projectId, documentId, draftId));
  return null;
}

/**
 * Delete your draft, with its versions, while you can still change it.
 * Then removes the Word files only it used, and opens the main document.
 */
export async function deleteDraft(projectId: string, documentId: string, draftId: string): Promise<ReviewResult> {
  const supabase = await signedInClient();
  const { data, error } = await supabase.rpc('delete_draft', { p_draft: draftId });
  if (error) {
    console.error('Delete draft failed:', error.message);
    if (error.code === '22023') return { error: 'This draft is waiting for review. Withdraw it first, then delete it.' };
    return { error: 'The draft couldn’t be deleted. Reload the page and try again.' };
  }
  const files = (data as string[] | null) ?? [];
  // The draft is gone either way; a file left behind is only clutter, readable by you alone.
  await removeFiles(supabase, files, 'a deleted draft’s');
  revalidatePath(`/projects/${projectId}/${documentId}`);
  redirect(`/projects/${projectId}/${documentId}`);
}

/** What a reviewer reads when the draft left review while they had it open. It's private to its author again, so which way it left can't be told. */
const NOT_WAITING = 'This draft isn’t waiting for review anymore. It was already sent back, or its author took it back to keep writing.';

/**
 * The owner returns a submitted draft with a note on what to change. `seen` is
 * the draft's version on their screen: if the author has resubmitted since,
 * the note would be about text that's no longer there, so nothing is sent.
 */
export async function sendBackDraft(projectId: string, documentId: string, draftId: string, note: string, seen: string | null): Promise<ReviewResult> {
  const n = note.trim();
  if (!n) return { error: 'Say what to change first.' };
  if (n.length > 500) return { error: 'Keep the note under 500 characters.' };
  const supabase = await signedInClient();
  const { data: draft, error: readError } = await supabase.from('drafts').select('head_version_id, status').eq('id', draftId).maybeSingle();
  if (readError) {
    console.error('Send back failed:', readError.message);
    return { error: 'The draft couldn’t be sent back. Reload the page and try again.' };
  }
  if (!draft) return { error: NOT_WAITING };
  if (draft.status === 'merged') return { error: 'This draft is already merged into the main document, so it can’t be sent back.' };
  if (draft.head_version_id !== seen) return { error: 'The author changed this draft after you opened it. Reload the page to read the newest text, then send it back if it still needs changes.' };
  const { error } = await supabase.rpc('send_back_draft', { p_draft: draftId, p_note: n });
  if (error) {
    console.error('Send back failed:', error.message);
    return { error: error.code === '22023' ? NOT_WAITING : 'The draft couldn’t be sent back. Reload the page and try again.' };
  }
  // It's private to its author again, so there's no draft page to stay on.
  revalidatePath(`/projects/${projectId}/${documentId}`);
  redirect(`/projects/${projectId}/${documentId}?sentback=${draftId}`);
}

/**
 * Merge a draft into the main document: work out the merged text here, then
 * save it as the next main version. If someone merged in between, or the draft changed, merge again.
 * A reviewer passes `seen`, the draft's version on their screen: if the author
 * has resubmitted since, nothing is merged that the reviewer hasn't read.
 */
export async function mergeDraft(projectId: string, documentId: string, draftId: string, seen?: string): Promise<ReviewResult> {
  const supabase = await signedInClient();
  for (let attempt = 0; attempt < 3; attempt++) {
    const view = await getDraftView(projectId, documentId, draftId);
    if (!view) return { error: seen ? NOT_WAITING : 'This draft couldn’t be found.' };
    if (!view.draft.mine && view.draft.version !== seen) return { error: 'The author changed this draft after you opened it. Reload the page to read the newest text, then merge.' };
    // Two people's edits to a spreadsheet aren't combined yet: only a draft of the newest version goes in, as it is.
    if (view.sheet && view.main.id !== view.base.id) {
      return { error: `Someone merged version ${view.main.number} after this draft was started, and merging it now would undo their changes. Make these changes in a new draft of version ${view.main.number}.` };
    }
    const preview = view.sheet ? { conflicts: 0, merged: view.ours } : previewMerge(view.base.content, view.ours, view.main.content);
    if (!preview.merged) {
      const n = preview.conflicts;
      return { error: `${n === 1 ? '1 paragraph conflicts' : `${n} paragraphs conflict`} with the main document. Settle them first.` };
    }
    // When the main document moved on, the merged text needs a file of its own. Otherwise the draft's file is it.
    const stored = view.main.id === view.base.id ? { file: null } : await storeMergedFile(supabase, projectId, view, preview.merged);
    if ('failed' in stored) return { error: stored.failed === 'full' ? `Nothing was merged. ${PROJECT_FULL}` : 'The merged Word file couldn’t be made, so nothing was merged. Try again in a moment. If it keeps happening, start a new draft from the newest version and upload your file there.' };
    const { error } = await supabase.rpc('merge_draft', { p_draft: draftId, p_main: view.main.id, p_content: preview.merged, p_file: stored.file, p_from: view.draft.rev });
    if (!error) {
      revalidatePath(`/projects/${projectId}/${documentId}`);
      redirect(`/projects/${projectId}/${documentId}?merged=${draftId}`);
    }
    // The author took it back, or it was sent back, at this very moment.
    if (seen && error.code === 'P0002') return { error: NOT_WAITING };
    if (error.code !== '40001') {
      console.error('Merge failed:', error.message);
      return { error: error.code === '42501' || error.code === '22023' ? error.message : 'The draft couldn’t be merged. Try again in a moment.' };
    }
  }
  return { error: 'This document or draft is changing right now. Try again in a moment.' };
}

/**
 * Settle the paragraphs you and the main document both changed, and bring
 * the newest main version into your draft. The settled text is worked out
 * here from your choices, so the browser only sends what you picked.
 */
export async function settleConflicts(projectId: string, documentId: string, draftId: string, choices: unknown): Promise<ReviewResult> {
  const supabase = await signedInClient();
  const view = await getDraftView(projectId, documentId, draftId);
  if (!view || !view.draft.mine || view.sheet) return { error: 'This draft couldn’t be found.' };
  const saved = parseChoices(choices);
  const out = settle(view.base.content, view.ours, view.main.content, saved);
  if ('unresolved' in out) {
    // The page asks for a choice on every conflict it shows. So one that's still unsettled is new, or
    // its text changed, since the page loaded.
    return {
      error: out.unresolved.some((id) => saved.has(id))
        ? 'A paragraph you settled changed while you were choosing, in the main document or in your draft. Reload the page to see it, then choose again.'
        : 'Another paragraph now needs a choice: the main document or your draft changed while you were choosing. Reload the page to see it, then choose again.',
    };
  }
  const stored = await storeMergedFile(supabase, projectId, view, out.doc);
  if ('failed' in stored) return { error: stored.failed === 'full' ? `Nothing was saved. ${PROJECT_FULL}` : 'The Word file couldn’t be updated with your choices, so nothing was saved. Try again in a moment. If you combined a table or a text box, keep one side instead.' };
  const { error } = await supabase.rpc('update_draft', { p_draft: draftId, p_main: view.main.id, p_content: out.doc, p_file: stored.file, p_from: view.draft.rev });
  if (error) {
    console.error('Settling conflicts failed:', error.message);
    if (error.code === '40001') return { error: 'The main document or your draft changed just now. Reload the page to see how they are now, then settle again.' };
    return { error: error.code === '22023' ? error.message : 'Your draft couldn’t be updated. Try again in a moment.' };
  }
  redirect(`${draftHref(projectId, documentId, draftId)}/changes`);
}

/**
 * Your edited Word or Excel file, as a new version of your draft. The browser put the
 * file in storage; here it's read back, its paragraphs are matched to your
 * draft's so the changes line up, and it's saved. Then your changes open.
 */
export async function uploadDraftVersion(projectId: string, documentId: string, draftId: string, file: { name: string; path: string; version?: string; /** The draft's rev on your page. */ rev: string }): Promise<ReviewResult> {
  const supabase = await signedInClient();
  const found = await getMyDraft(projectId, documentId, draftId);
  if (!file.path.startsWith(`${projectId}/`)) return { error: 'That file isn’t in this project.' };
  if (!found) {
    await removeFiles(supabase, [file.path], 'a missing draft’s');
    return { error: 'This draft couldn’t be found.' };
  }
  if (kindOf(file.path) !== found.draft.file?.kind) return { error: `${file.name} isn’t ${FILES[found.draft.file?.kind ?? 'word'].a}, like this draft.` };
  const { data, error: downloadError } = await supabase.storage.from('files').download(file.path);
  if (downloadError || !data) {
    console.error('Reading the upload failed:', downloadError?.message);
    return { error: `${file.name} couldn’t be read. Try uploading it again.` };
  }
  const saved = await saveDraftFile(supabase, found, new Uint8Array(await data.arrayBuffer()), file.path, file.name, `Uploaded ${file.name}`, file.rev, file.version);
  if ('error' in saved) return saved;
  revalidatePath(`/projects/${projectId}/${documentId}`);
  redirect(`${draftHref(projectId, documentId, draftId)}/changes`);
}

/**
 * The quick way to upload a new version: the browser sends only the parts of
 * the file that differ from the version you edited from (`from`), and its
 * SHA-256. The file is put back together here, from that version's stored
 * file and the parts sent, and saved only if it's the exact file you chose.
 * `{ retry: true }` means: send the whole file the usual way instead.
 */
export async function uploadDraftParts(projectId: string, documentId: string, draftId: string, form: FormData): Promise<ReviewResult | { retry: true }> {
  const supabase = await signedInClient();
  const found = await getMyDraft(projectId, documentId, draftId);
  if (!found) return { error: 'This draft couldn’t be found.' };
  const name = String(form.get('name') ?? 'Your file').slice(0, 200);
  const from = String(form.get('from') ?? '');
  const hash = String(form.get('hash') ?? '');
  const index = form.get('index');
  if (from !== found.draft.file?.download || found.draft.file.kind !== 'word' || !/^[0-9a-f]{64}$/.test(hash) || !(index instanceof Blob)) return { retry: true };

  const { data: version } = await supabase.from('versions').select('file').eq('id', from).eq('document_id', documentId).maybeSingle();
  const earlierPath = version?.file as string | null | undefined;
  if (!earlierPath) return { retry: true };
  const { data: earlier, error: readError } = await supabase.storage.from('files').download(earlierPath);
  if (readError || !earlier) return { retry: true };

  // Each part's key, then its bytes, in the same order.
  const keys = form.getAll('key');
  const parts = form.getAll('part');
  if (keys.length !== parts.length) return { retry: true };
  const sent = new Map<string, Uint8Array>();
  for (const [i, part] of parts.entries()) {
    if (!(part instanceof Blob) || typeof keys[i] !== 'string') return { retry: true };
    sent.set(keys[i] as string, new Uint8Array(await part.arrayBuffer()));
  }
  const bytes = rebuild(new Uint8Array(await index.arrayBuffer()), sent, new Uint8Array(await earlier.arrayBuffer()));
  if (!bytes || bytes.length > MAX_DOCX || createHash('sha256').update(bytes).digest('hex') !== hash) return { retry: true };

  const path = `${projectId}/${crypto.randomUUID()}.docx`;
  const { error: upError } = await supabase.storage.from('files').upload(path, new Blob([bytes as BlobPart], { type: DOCX_TYPE }), { contentType: DOCX_TYPE, upsert: false });
  if (upError) {
    console.error('Saving the upload failed:', upError.message);
    return (await isProjectFull(supabase, projectId)) ? { error: PROJECT_FULL } : { retry: true };
  }
  const saved = await saveDraftFile(supabase, found, bytes, path, name, `Uploaded ${name}`, String(form.get('rev') ?? ''), String(form.get('version') ?? ''));
  if ('error' in saved) return saved;
  revalidatePath(`/projects/${projectId}/${documentId}`);
  redirect(`${draftHref(projectId, documentId, draftId)}/changes`);
}

/** Brings your Google Docs copy back into your draft as a new version, then opens your changes. */
export async function updateFromGoogle(projectId: string, documentId: string, draftId: string): Promise<ReviewResult> {
  const supabase = await signedInClient();
  const found = await getMyDraft(projectId, documentId, draftId);
  if (!found) return { error: 'This draft couldn’t be found.' };
  const copy = found.draft.google;
  const kind = found.draft.file?.kind ?? 'word';
  const { ext, type, google, copy: yours } = FILES[kind];
  if (!copy) return { error: `Open your draft in ${google} first.` };
  if (!copy.current) return { error: `Your draft changed since you opened it in ${google}. Open it in ${google} again to get a copy of how it is now.` };
  let bytes: Uint8Array;
  try {
    bytes = await exportGoogleDoc(supabase, copy.file, kind);
  } catch (e) {
    if (!(e instanceof GoogleError)) throw e;
    if (e.problem === 'failed') console.error(e.message);
    return { error: googleMessage(e, kind) };
  }
  const path = `${projectId}/${crypto.randomUUID()}.${ext}`;
  const { error: upError } = await supabase.storage.from('files').upload(path, new Blob([bytes as BlobPart], { type }), { contentType: type, upsert: false });
  if (upError) {
    console.error('Saving the Google Doc failed:', upError.message);
    return { error: (await isProjectFull(supabase, projectId)) ? PROJECT_FULL : `Y${yours.slice(1)} couldn’t be saved. Try again in a moment.` };
  }
  const saved = await saveDraftFile(supabase, found, bytes, path, `Y${yours.slice(1)}`, `Updated from ${google}`, found.draft.rev);
  if ('error' in saved) return saved;
  // The copy now matches the draft again, so the next update can come from it too.
  await supabase.rpc('set_draft_google', { p_draft: draftId, p_file: copy.file, p_from: saved.version });
  revalidatePath(`/projects/${projectId}/${documentId}`);
  redirect(`${draftHref(projectId, documentId, draftId)}/changes`);
}

/**
 * Whether your Google Docs copy has text that isn't in your draft yet. The
 * draft page asks when you come back to it, so it can offer to bring it back.
 */
export async function checkGoogleDoc(projectId: string, documentId: string, draftId: string): Promise<{ changed: boolean } | { error: string }> {
  const supabase = await signedInClient();
  const found = await getMyDraft(projectId, documentId, draftId);
  const copy = found?.draft.google;
  if (!found || !copy?.current) return { changed: false };
  const kind = found.draft.file?.kind ?? 'word';
  let doc;
  try {
    doc = await readIntoDraft(supabase, found, await exportGoogleDoc(supabase, copy.file, kind));
  } catch (e) {
    if (e instanceof DocxError || e instanceof XlsxError) return { changed: true };
    if (!(e instanceof GoogleError)) throw e;
    if (e.problem === 'failed') console.error(e.message);
    // Only worth saying when you can do something about it.
    return e.problem === 'gone' || e.problem === 'not-connected' ? { error: googleMessage(e, kind) } : { changed: false };
  }
  return { changed: !sameContent(found, doc) };
}

/** Forgets your Google sign-in here, and cancels it at Google. */
export async function disconnectGoogle(path: string): Promise<void> {
  await disconnect(await signedInClient());
  revalidatePath(path.startsWith('/') && !path.startsWith('//') ? path : '/projects');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The Word file of the draft as it stands, or null if it has none. */
async function draftFile(supabase: Awaited<ReturnType<typeof createClient>>, found: NonNullable<Awaited<ReturnType<typeof getMyDraft>>>): Promise<Uint8Array | null> {
  if (!found.draft.file) return null;
  const { data: version } = await supabase.from('versions').select('file').eq('id', found.draft.file.download).maybeSingle();
  const { data } = version?.file ? await supabase.storage.from('files').download(version.file as string) : { data: null };
  return data && new Uint8Array(await data.arrayBuffer());
}

/** A new file of the draft as text, matched to the draft's paragraphs, with the ones whose footnotes changed marked and pictures that were only saved again kept. */
async function readIntoDraft(supabase: Awaited<ReturnType<typeof createClient>>, found: NonNullable<Awaited<ReturnType<typeof getMyDraft>>>, bytes: Uint8Array): Promise<Doc> {
  if (found.draft.file?.kind === 'sheet') return matchSheets(found.draft.content, readXlsx(bytes));
  const before = { bytes: await draftFile(supabase, found), content: found.draft.content };
  const content = matchIds(before.content, await readDocxLike(bytes, before.content, async () => before.bytes));
  return markNotes(before, { bytes, content: await keepPictures(before, { bytes, content }) });
}

/** Reads a stored Word file into the draft as its next version. A file that isn't saved is removed again. */
async function saveDraftFile(...args: Parameters<typeof tryDraftFile>) {
  const saved = await tryDraftFile(...args);
  if ('error' in saved) {
    const [supabase, , , path] = args;
    // Storage refuses if a version does use it, so this can't take a file away from one.
    const { error } = await supabase.storage.from('files').remove([path]);
    if (error) console.error('Removing an unsaved upload failed:', error.message);
  }
  return saved;
}

const CHANGED: ReviewResult = {
  error: 'Your draft changed after this page opened, maybe in another tab or on another device, so nothing was added. The page now shows your newest draft. If this should come after it, try again.',
  changed: true,
};

async function tryDraftFile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  found: NonNullable<Awaited<ReturnType<typeof getMyDraft>>>,
  bytes: Uint8Array,
  path: string,
  name: string,
  note: string,
  /** The draft's rev this file goes after. */
  rev: string,
  /** The new version's id, made by the browser so it can keep the file under it. */
  id?: string,
): Promise<ReviewResult | { version: string }> {
  if (found.draft.rev !== rev) return CHANGED;
  if (found.draft.status !== 'open' && found.draft.status !== 'sent_back') return { error: 'This draft is waiting for review, so it can’t be changed now. Withdraw it first.' };
  let doc;
  try {
    doc = await readIntoDraft(supabase, found, bytes);
  } catch (e) {
    if (e instanceof XlsxError) return { error: xlsxMessage(name, e) };
    if (!(e instanceof DocxError)) throw e;
    return { error: docxMessage(name, e) };
  }
  if (sameContent(found, doc)) {
    if (found.draft.file?.kind === 'sheet') return { error: `${name} has the same values and formulas as your draft, so there’s nothing new to save. Changes to only charts, colours or comments don’t count yet. Did you save it after editing?` };
    return { error: `${name} has the same text as your draft, so there’s nothing new to save. Did you save it after editing?` };
  }
  const { data, error } = await supabase.rpc('upload_draft_version', {
    p_draft: found.draft.id,
    p_content: doc,
    p_file: path,
    p_note: note.slice(0, 200),
    p_id: id && UUID.test(id) ? id : crypto.randomUUID(),
    p_from: rev,
  });
  if (error?.code === '40001') return CHANGED;
  if (error) {
    console.error('Saving the upload failed:', error.message);
    return { error: error.code === '22023' ? error.message : 'Your file couldn’t be saved. Try again in a moment.' };
  }
  return { version: data as string };
}

/** Whether a file read into the draft (`after`) has nothing new. */
function sameContent({ draft }: NonNullable<Awaited<ReturnType<typeof getMyDraft>>>, after: Doc) {
  return draft.file?.kind === 'sheet' ? diffSheets(draft.content, after).changes === 0 : sameText(draft.content, after);
}

function sameText(before: Doc, after: Doc) {
  return after.length === before.length && after.every((b, i) => b.id === before[i].id && sameBlock(b, before[i]) && b.notes === before[i].notes);
}
