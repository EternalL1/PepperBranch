import 'server-only';
import { headers } from 'next/headers';
import * as demo from './demo';
import { type FileKind, kindOf } from './files';
import type { DocumentSummary, HistoryEntry, Person, Project, Slot } from './demo';
import { type Against, type ComparedSide, type Comparison, buildHistory, compareVersions } from './history';
import { comparedFiles, type SavedVersion } from './versioning/review';
import type { Cell, Doc } from './versioning/types';
import { hasSupabase } from './supabase/config';
import { isSample } from './sample';
import { createClient } from './supabase/server';
import { getClaimedUser } from './supabase/user';
import { when } from './when';

/*
 * What the pages read. With Supabase set up, your own projects come from the
 * database, through the access rules in supabase/migrations (you only ever
 * get projects you're a member of). The practice project stays reachable by
 * its address, and is all there is without Supabase.
 *
 * Every read here waits for the request (it needs your session), so render
 * the parts that use them inside <Suspense>.
 */

export { isSample } from './sample';

type MemberRow = { user_id: string; role: 'owner' | 'member'; slot: number; profiles: { name: string } | null };
type DocumentRow = { id: string; title: string; updated_at: string; created_by: string | null };
type ProjectRow = {
  id: string;
  name: string;
  about: string;
  merge_policy: 'anyone' | 'owner';
  updated_at: string;
  project_members: MemberRow[];
  documents: DocumentRow[];
};

const PROJECT = 'id, name, about, merge_policy, updated_at, project_members(user_id, role, slot, profiles(name)), documents(id, title, updated_at, created_by)';

/** Colours cycle after six members (theme.css has --author-1 to 6). */
const slot = (n: number) => ((((n - 1) % 6) + 6) % 6) + 1 as Slot;

/** Your projects, most recently changed first. Without Supabase, the practice project. */
export async function listProjects(): Promise<Project[]> {
  if (!hasSupabase) return demo.listProjects();
  const supabase = await createClient();
  const clock = await yourClock();
  // Signed out, there's nothing to read (the page sends you to sign in).
  const user = await getClaimedUser(supabase);
  if (!user) return [];
  const [{ data, error }, { data: drafts, error: draftsError }] = await Promise.all([
    supabase.from('projects').select(PROJECT).order('updated_at', { ascending: false }),
    supabase.from('drafts').select('document_id, author_id, status').in('status', ['submitted', 'sent_back']),
  ]);
  if (error) throw new Error(`Couldn’t load your projects: ${error.message}`);
  // The labels are a hint, so the projects still show without them.
  if (draftsError) console.error('Loading drafts for the project cards failed:', draftsError.message);
  return (data as unknown as ProjectRow[]).map((row) => {
    const project = toProject(row, user.id, clock);
    const here = (drafts ?? []).filter((d) => row.documents.some((x) => x.id === d.document_id));
    const waiting = project.role === 'Owner' ? here.filter((d) => d.status === 'submitted').length : 0;
    if (waiting) project.status = { label: `${waiting} to review`, due: true };
    else if (here.some((d) => d.status === 'sent_back' && d.author_id === user.id)) project.status = { label: 'Sent back to you', due: true };
    return project;
  });
}

/**
 * One project, or undefined if it doesn't exist or you're not in it (the page
 * shows the same 404 for both). Owners also get the invite link, unless
 * `invite` is false: screens that don't show it skip that extra read.
 */
export async function getProject(id: string, { invite = true }: { invite?: boolean } = {}): Promise<Project | undefined> {
  if (isSample(id) || !hasSupabase) return demo.getProject(id);
  const supabase = await createClient();
  const user = await getClaimedUser(supabase);
  if (!user) return undefined;
  const [{ data, error }, { data: newest }] = await Promise.all([
    supabase.from('projects').select(PROJECT).eq('id', id).maybeSingle(),
    // Only owners get a row. Usually the link current_invite would give, without a second trip.
    invite
      ? supabase.from('invites').select('code, expires_at').eq('project_id', id).eq('revoked', false).order('created_at', { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (error) throw new Error(`Couldn’t load the project: ${error.message}`);
  if (!data) return undefined;
  const project = toProject(data as unknown as ProjectRow, user.id, await yourClock());
  if (invite && project.role === 'Owner') {
    const link = newest && Date.parse(newest.expires_at as string) > Date.now() + 86_400_000 ? newest : null;
    // No link that works past tomorrow: this makes one, good for 7 days.
    const code = link?.code ?? (await supabase.rpc('current_invite', { p_project: id })).data;
    if (code) {
      project.inviteCode = code as string;
      project.inviteUntil = await yourDay((link?.expires_at as string | undefined) ?? new Date(Date.now() + 7 * 86_400_000).toISOString());
    }
  }
  return project;
}

/** A document card's first page: its opening paragraphs and, if it's a Word file, the version to draw it from. */
export type DocumentPreview = { blocks: Doc; file?: string; kind?: FileKind | null };

/** How much of each document a card shows; the rest is off the bottom of its little page. */
const PREVIEW_BLOCKS = 12;

/**
 * The newest main version of each of the project's documents, cut to what its
 * card shows. The database does the cutting, in one request: a thesis is
 * 200 KB, its first paragraphs 1 KB.
 */
export async function getDocumentPreviews(projectId: string): Promise<Record<string, DocumentPreview>> {
  if (isSample(projectId)) return demo.practicePreviews(projectId);
  if (!hasSupabase) return {};
  const supabase = await createClient();
  const first = Array.from({ length: PREVIEW_BLOCKS }, (_, i) => `b${i}:content->${i}`).join(', ');
  const { data, error } = await supabase
    .from('documents')
    .select(`id, versions!versions_document_id_fkey(id, file, ${first})`)
    .eq('project_id', projectId)
    .is('versions.draft_id', null)
    .order('number', { referencedTable: 'versions', ascending: false })
    .limit(1, { referencedTable: 'versions' });
  // The cards still work without their little pages.
  if (error) console.error('Loading the document cards’ pages failed:', error.message);
  const out: Record<string, DocumentPreview> = {};
  for (const d of (data ?? []) as unknown as { id: string; versions: Record<string, unknown>[] }[]) {
    const v = d.versions[0];
    if (!v) continue;
    const blocks = Array.from({ length: PREVIEW_BLOCKS }, (_, i) => v[`b${i}`] as Doc[number] | null).filter((b) => b !== null);
    out[d.id] = { blocks: blocks.map((b) => ({ ...b, runs: b.runs.map((r) => ({ ...r, text: r.text.slice(0, 400) })), ...(b.cells && { cells: b.cells.slice(0, 6).map(([n, text]): Cell => [n, text.slice(0, 40)]) }) })), file: v.file ? (v.id as string) : undefined, kind: kindOf(v.file as string | null) };
  }
  return out;
}

export type MainVersion = {
  id: string;
  number: number;
  note: string;
  by: Person | undefined;
  when: string;
  /** The Word or Excel file this version was saved from, if any: its path in storage. */
  file?: string | null;
};

/**
 * A document and its newest main version, or undefined if it doesn't exist
 * or you're not in its project. Real projects only (sample documents come
 * from lib/demo). Without its text, which is big and often isn't needed:
 * getContent reads that.
 */
export async function getLiveDocument(projectId: string, documentId: string): Promise<{ project: Project; document: { id: string; title: string }; main: MainVersion } | undefined> {
  if (!hasSupabase || isSample(projectId) || isSample(documentId)) return undefined;
  const supabase = await createClient();
  const clock = await yourClock();
  // The project and the newest version load together; the database only shows the version to members.
  const [project, { data, error }] = await Promise.all([
    getProject(projectId, { invite: false }),
    supabase
      .from('versions')
      .select('id, number, note, author_id, created_at, file')
      .eq('document_id', documentId)
      .is('draft_id', null)
      .order('number', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const document = project?.documents.find((d) => d.id === documentId);
  if (!project || !document) return undefined;
  if (error) throw new Error(`Couldn’t load the document: ${error.message}`);
  if (!data) return undefined;
  const author = project.members.find((m) => m.id === data.author_id);
  return {
    project,
    document: { id: document.id, title: document.title },
    main: { id: data.id as string, number: data.number as number, note: data.note as string, by: author && { name: author.name, slot: author.slot }, when: clock(data.created_at as string), file: data.file as string | null },
  };
}

/** One main version, for finding who changed a paragraph (lastChange). */
export type MainStep = { number: number; content: Doc; by: Person | undefined };

/** The main versions since a draft started, from the one it started from to the newest, with who made each. */
export async function getMainSteps(view: DraftView): Promise<MainStep[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('versions')
    .select('number, author_id, content')
    .eq('document_id', view.document.id)
    .is('draft_id', null)
    .gte('number', view.base.number)
    .lte('number', view.main.number)
    .order('number', { ascending: true });
  if (error) throw new Error(`Couldn’t load the main document’s versions: ${error.message}`);
  return data.map((v) => ({ number: v.number as number, content: v.content as Doc, by: view.project.members.find((m) => m.id === v.author_id) }));
}

/** A version's text. */
export async function getContent(versionId: string): Promise<Doc> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('versions').select('content').eq('id', versionId).single();
  if (error) throw new Error(`Couldn’t load the document’s text: ${error.message}`);
  return data.content as Doc;
}

export type DraftStatus = 'open' | 'submitted' | 'sent_back' | 'merged';
export type MyDraft = { id: string; name: string; status: DraftStatus; when: string };

/** Your own drafts of a document, newest first. */
export async function listMyDrafts(documentId: string): Promise<MyDraft[]> {
  if (!hasSupabase || isSample(documentId)) return [];
  const supabase = await createClient();
  const clock = await yourClock();
  const user = await getClaimedUser(supabase);
  if (!user) return [];
  const { data, error } = await supabase.from('drafts').select('id, name, status, updated_at').eq('document_id', documentId).eq('author_id', user.id).order('updated_at', { ascending: false });
  if (error) throw new Error(`Couldn’t load your drafts: ${error.message}`);
  return data.map((d) => ({ id: d.id as string, name: d.name as string, status: d.status as DraftStatus, when: clock(d.updated_at as string) }));
}

export type DraftVersionRow = { id: string; note: string; when: string };
export type LiveDraft = {
  project: Project;
  document: { id: string; title: string };
  draft: {
    id: string;
    name: string;
    status: DraftStatus;
    reviewNote: string;
    /** Changes whenever the draft does. A save says which one it started from. */
    rev: string;
    startedFrom: number;
    content: Doc;
    versions: DraftVersionRow[];
    /**
     * Set when the draft started from a Word or Excel file: you edit the file and upload
     * it, instead of writing here. `download` is the version to edit from: your
     * newest upload, else the main version you started from.
     */
    file: { download: string; kind: FileKind } | null;
    /** Your Google Docs copy of the draft, and whether it still has the draft's newest text. */
    google: { file: string; current: boolean } | null;
  };
};

/**
 * One of your drafts, with what you last wrote (the autosave, else its newest
 * version, else the main version it started from) and its saved versions.
 * Undefined if it isn't yours or doesn't exist.
 */
export async function getMyDraft(projectId: string, documentId: string, draftId: string): Promise<LiveDraft | undefined> {
  if (isSample(draftId)) return undefined;
  const supabase = await createClient();
  const clock = await yourClock();
  const [found, user, { data: d, error }] = await Promise.all([
    getLiveDocument(projectId, documentId),
    getClaimedUser(supabase),
    supabase
      .from('drafts')
      .select('id, name, status, review_note, author_id, working, base_version_id, head_version_id, rev, google_file, google_from')
      .eq('id', draftId)
      .eq('document_id', documentId)
      .maybeSingle(),
  ]);
  // Signed out, the reads are refused too; the page sends you to sign in.
  if (!user) return undefined;
  if (error) throw new Error(`Couldn’t load the draft: ${error.message}`);
  if (!found || !d || d.author_id !== user.id) return undefined;

  // The text to open: the autosave if there is one, else the newest version, else where it started.
  const from = d.working ? null : ((d.head_version_id as string | null) ?? (d.base_version_id as string));
  const [{ data: base }, { data: versions }, { data: latest }] = await Promise.all([
    supabase.from('versions').select('number, file').eq('id', d.base_version_id).single(),
    supabase.from('versions').select('id, note, created_at, file').eq('draft_id', draftId).order('created_at', { ascending: false }),
    from ? supabase.from('versions').select('content').eq('id', from).single() : Promise.resolve({ data: null }),
  ]);
  if (!base) throw new Error('Couldn’t load the version this draft started from');
  const content = (d.working as Doc | null) ?? ((latest?.content as Doc | undefined) ?? []);
  // The Word file of the draft as it stands: your newest upload, else where it started.
  const download = base.file ? ((versions ?? []).find((v) => v.id === d.head_version_id && v.file)?.id ?? (d.base_version_id as string)) : null;
  return {
    project: found.project,
    document: found.document,
    draft: {
      id: d.id as string,
      name: d.name as string,
      status: d.status as DraftStatus,
      reviewNote: d.review_note as string,
      rev: d.rev as string,
      startedFrom: base.number as number,
      content,
      versions: (versions ?? []).map((v) => ({ id: v.id as string, note: v.note as string, when: clock(v.created_at as string) })),
      file: download ? { download, kind: kindOf(base.file as string) ?? 'word' } : null,
      google: d.google_file ? { file: d.google_file as string, current: d.google_from === download } : null,
    },
  };
}

export type DraftView = {
  project: Project;
  document: { id: string; title: string };
  draft: { id: string; name: string; status: DraftStatus; reviewNote: string; when: string; author: Project['members'][number] | undefined; mine: boolean; /** Its newest saved version: what a submitted draft says. */ version: string | null; /** Changes whenever the draft does. */ rev: string };
  /** The main version the draft started from. */
  base: { id: string; number: number; content: Doc };
  /** What the draft says now: the autosave, else its newest version, else where it started. */
  ours: Doc;
  /** The main document now. */
  main: MainVersion & { content: Doc };
  /**
   * Version ids whose Word files show the comparison as real pages: where the
   * draft started, and the draft (see comparedFiles).
   */
  files: { before: string; after: string } | null;
  /** It's a spreadsheet, compared cell by cell. */
  sheet: boolean;
};

/**
 * A draft as anyone allowed to see it: its author always, other members once
 * it's submitted or merged. Undefined otherwise.
 */
export async function getDraftView(projectId: string, documentId: string, draftId: string): Promise<DraftView | undefined> {
  if (isSample(draftId)) return undefined;
  const supabase = await createClient();
  const clock = await yourClock();
  // Each read is a trip to the database, so the independent ones go together.
  const [found, user, { data: d, error }] = await Promise.all([
    getLiveDocument(projectId, documentId),
    getClaimedUser(supabase),
    supabase
      .from('drafts')
      .select('id, name, status, review_note, author_id, working, base_version_id, head_version_id, rev, updated_at')
      .eq('id', draftId)
      .eq('document_id', documentId)
      .maybeSingle(),
  ]);
  // Signed out, the reads are refused too; the page sends you to sign in.
  if (!user) return undefined;
  if (error) throw new Error(`Couldn’t load the draft: ${error.message}`);
  if (!found || !d) return undefined;
  const ids = [found.main.id, d.base_version_id as string, ...(d.head_version_id ? [d.head_version_id as string] : [])];
  const { data: rows, error: vError } = await supabase.from('versions').select('id, number, content, file').in('id', ids);
  if (vError) throw new Error(`Couldn’t load the draft: ${vError.message}`);
  const base = rows?.find((v) => v.id === d.base_version_id);
  if (!base) throw new Error('Couldn’t load the version this draft started from');
  const main = rows?.find((v) => v.id === found.main.id);
  if (!main) throw new Error('Couldn’t load the main document');
  const head = rows?.find((v) => v.id === d.head_version_id);
  const working = d.working as Doc | null;
  return {
    project: found.project,
    document: found.document,
    draft: {
      id: d.id as string,
      name: d.name as string,
      status: d.status as DraftStatus,
      reviewNote: d.review_note as string,
      when: clock(d.updated_at as string),
      author: found.project.members.find((m) => m.id === d.author_id),
      mine: d.author_id === user.id,
      version: d.head_version_id as string | null,
      rev: d.rev as string,
    },
    base: { id: base.id as string, number: base.number as number, content: base.content as Doc },
    ours: (d.working as Doc | null) ?? (head?.content as Doc | undefined) ?? (base.content as Doc),
    main: { ...found.main, content: main.content as Doc },
    sheet: kindOf(base.file as string | null) === 'sheet',
    files: comparedFiles(base as SavedVersion, head as SavedVersion | undefined, working),
  };
}

export type WaitingDraft = { id: string; name: string; when: string; by: Project['members'][number] | undefined };

/** Drafts of a document waiting for the owner's review, oldest first. */
export async function listWaiting(project: Project, documentId: string): Promise<WaitingDraft[]> {
  if (!hasSupabase || isSample(documentId)) return [];
  const supabase = await createClient();
  const clock = await yourClock();
  const { data, error } = await supabase
    .from('drafts')
    .select('id, name, author_id, updated_at')
    .eq('document_id', documentId)
    .eq('status', 'submitted')
    .order('updated_at', { ascending: true });
  if (error) throw new Error(`Couldn’t load the drafts waiting for review: ${error.message}`);
  return data.map((d) => ({ id: d.id as string, name: d.name as string, when: clock(d.updated_at as string), by: project.members.find((m) => m.id === d.author_id) }));
}

/** Every draft waiting for review in a real project, oldest first, for its Reviews tab. */
export async function listProjectWaiting(project: Project): Promise<Project['reviews']> {
  if (!hasSupabase || !project.live || !project.documents.length) return [];
  const supabase = await createClient();
  const clock = await yourClock();
  const { data, error } = await supabase
    .from('drafts')
    .select('id, name, author_id, document_id, updated_at')
    .in(
      'document_id',
      project.documents.map((d) => d.id),
    )
    .eq('status', 'submitted')
    .order('updated_at', { ascending: true });
  if (error) throw new Error(`Couldn’t load the drafts waiting for review: ${error.message}`);
  return data.flatMap((d) => {
    const by = project.members.find((m) => m.id === d.author_id);
    const doc = project.documents.find((x) => x.id === d.document_id);
    if (!by || !doc) return [];
    return [{ title: d.name as string, by, document: doc.title, note: `Submitted ${clock(d.updated_at as string).replace(/^(Today|Yesterday)/, (w) => w.toLowerCase())}.`, href: `/projects/${project.id}/${doc.id}/drafts/${d.id}` }];
  });
}

const HISTORY = 'id, parents, draft_id, number, author_id, note, created_at, content, file';

export type LiveHistory = {
  project: Project;
  document: { id: string; title: string };
  entries: HistoryEntry[];
  /** You may restore older versions: anyone may merge, or you're the owner. */
  canRestore: boolean;
  /** There are older versions than these. */
  more: boolean;
};

/**
 * A real document's history: its main versions and the versions in drafts you
 * can see (yours, and others' once submitted). The newest `show` of them:
 * each comes with its whole text, to work out what it changed.
 */
export async function getHistory(projectId: string, documentId: string, show: number): Promise<LiveHistory | undefined> {
  if (!hasSupabase || isSample(projectId) || isSample(documentId)) return undefined;
  const supabase = await createClient();
  const [project, { data, error }] = await Promise.all([
    getProject(projectId, { invite: false }),
    supabase
      .from('versions')
      .select(HISTORY)
      .eq('document_id', documentId)
      .order('created_at', { ascending: false })
      .limit(show),
  ]);
  const document = project?.documents.find((d) => d.id === documentId);
  if (!project || !document) return undefined;
  if (error) throw new Error(`Couldn’t load the history: ${error.message}`);
  const rows = [...data];
  // The page is built around the current main version, so it's always there, however many draft versions are newer.
  if (rows.length === show && !rows.some((r) => r.draft_id === null)) {
    const { data: current } = await supabase.from('versions').select(HISTORY).eq('document_id', documentId).is('draft_id', null).order('number', { ascending: false }).limit(1).maybeSingle();
    if (current) rows.push(current);
  }
  // What the oldest ones changed is against versions that aren't on the page, so read just the text of those.
  const here = new Set(rows.map((r) => r.id as string));
  const before = [...new Set(rows.flatMap((r) => ((r.parents as string[] | null) ?? []).slice(0, 1)))].filter((id) => !here.has(id));
  const { data: older } = before.length ? await supabase.from('versions').select('id, content').in('id', before) : { data: [] };
  const people = new Map(project.members.map((m) => [m.id, { name: m.name, slot: m.slot }]));
  const entries = buildHistory(
    rows.map((r) => ({
      id: r.id as string,
      parents: (r.parents as string[] | null) ?? [],
      draftId: r.draft_id as string | null,
      number: r.number as number | null,
      authorId: r.author_id as string | null,
      note: r.note as string,
      createdAt: r.created_at as string,
      content: r.content as Doc,
      sheet: kindOf(r.file as string | null) === 'sheet',
    })),
    (id) => (id && people.get(id)) || { name: 'A former member', slot: 6 },
    await yourClock(),
    new Map((older ?? []).map((v) => [v.id as string, v.content as Doc])),
  );
  return { project, document: { id: document.id, title: document.title }, entries, canRestore: project.policy === 'anyone' || project.role === 'Owner', more: data.length === show };
}

/**
 * A version of a real document beside the one before it on its own line, or
 * (for an older main version) the current one. Undefined if you can't see it.
 */
export async function getComparison(projectId: string, documentId: string, versionId: string, against: Against): Promise<Comparison | undefined> {
  const supabase = await createClient();
  const read = () => supabase.from('versions').select('id, parents, number, content, file, documents!inner(project_id)').eq('document_id', documentId).eq('documents.project_id', projectId);
  const find = async (query: ReturnType<typeof read>) => {
    const { data, error } = await query.maybeSingle();
    if (error) throw new Error(`Couldn’t load the version: ${error.message}`);
    return data;
  };
  const [version, current] = await Promise.all([
    find(read().eq('id', versionId)),
    against === 'current' ? find(read().is('draft_id', null).order('number', { ascending: false }).limit(1)) : null,
  ]);
  if (!version) return undefined;
  const side = (v: NonNullable<typeof version>): ComparedSide => ({ doc: v.content as Doc, file: v.file ? (v.id as string) : null, number: v.number as number | null });
  const sheet = kindOf(version.file as string | null) === 'sheet';
  if (against === 'current') return current ? compareVersions(side(version), side(current), sheet) : undefined;
  const parent = (version.parents as string[] | null)?.[0];
  const before = parent ? await find(read().eq('id', parent)) : null;
  // There is one, but you can't see it: don't pass this version off as the first.
  if (parent && !before) return undefined;
  return compareVersions(before ? side(before) : undefined, side(version), sheet);
}

export type InvitePreview = { code: string; project: { id: string; name: string }; from: Person; expired: boolean };

/** What an invite link shows before you join. Practice codes (practice-…) show the practice project. */
export async function getInvite(code: string): Promise<InvitePreview | undefined> {
  const sample = demo.getInvite(code);
  if (sample || !hasSupabase) return sample;
  const supabase = await createClient();
  const { data } = await supabase.rpc('invite_preview', { p_code: code });
  const row = (data as { project_id: string; project_name: string; from_name: string; from_slot: number; expired: boolean }[] | null)?.[0];
  if (!row) return undefined;
  return { code, project: { id: row.project_id, name: row.project_name }, from: { name: row.from_name, slot: slot(row.from_slot) }, expired: row.expired };
}

/** Your name and picture, as other members see them. */
export async function getProfile(): Promise<{ name: string; avatarUrl: string | null } | null> {
  if (!hasSupabase) return null;
  const supabase = await createClient();
  const user = await getClaimedUser(supabase);
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('name, avatar_url').eq('id', user.id).maybeSingle();
  return data ? { name: data.name as string, avatarUrl: (data.avatar_url as string | null) ?? null } : null;
}

function toProject(row: ProjectRow, me: string | undefined, clock: (iso: string) => string): Project {
  const members = [...row.project_members].sort((a, b) => a.slot - b.slot);
  const people = new Map(members.map((m) => [m.user_id, { name: m.profiles?.name ?? 'Former member', slot: slot(m.slot) }]));
  const mine = members.find((m) => m.user_id === me);
  const documents: DocumentSummary[] = [...row.documents]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map((d) => {
      const by = d.created_by ? people.get(d.created_by) : undefined;
      return { id: d.id, title: d.title, lastChange: by ? `${by.name} created the document` : 'Created', lastBy: by, drafts: 0, when: clock(d.updated_at) };
    });
  // The card's page picture: a stable line and colour from the project's id.
  const seed = parseInt(row.id.slice(0, 2), 16);
  return {
    id: row.id,
    name: row.name,
    about: row.about,
    role: mine?.role === 'owner' ? 'Owner' : 'Member',
    members: members.map((m) => ({ ...people.get(m.user_id)!, role: m.role === 'owner' ? 'Owner' : 'Member', id: m.user_id })),
    documents,
    reviews: [],
    policy: row.merge_policy,
    updated: clock(row.updated_at),
    thumb: { slot: slot((seed % members.length) + 1), mark: (seed % 4) + 1 },
    live: true,
  };
}

/** A day still to come, like "December 30", in your own time zone. */
async function yourDay(iso: string) {
  const timeZone = (await headers()).get('x-vercel-ip-timezone') ?? undefined;
  return new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone });
}

/** Writes times in your own time zone, which Vercel works out from your address. */
async function yourClock() {
  const zone = (await headers()).get('x-vercel-ip-timezone') ?? undefined;
  return (iso: string) => when(iso, zone);
}
