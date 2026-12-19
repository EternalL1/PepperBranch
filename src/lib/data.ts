import 'server-only';
import * as demo from './demo';
import type { DocumentSummary, Person, Project, Slot } from './demo';
import { hasSupabase } from './supabase/config';
import { createClient } from './supabase/server';

/*
 * What the pages read. With Supabase set up, your own projects come from the
 * database, through the access rules in supabase/migrations (you only ever
 * get projects you're a member of). The sample projects stay reachable by
 * their addresses, and are all there is without Supabase.
 *
 * Every read here waits for the request (it needs your session), so render
 * the parts that use them inside <Suspense>.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The sample projects have readable ids (thesis-group-3); real ones are UUIDs. */
export const isSample = (id: string) => !UUID.test(id);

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

/** Your projects, most recently changed first. Without Supabase, the sample projects. */
export async function listProjects(): Promise<Project[]> {
  if (!hasSupabase) return demo.listProjects();
  const supabase = await createClient();
  // Signed out, there's nothing to read (the page sends you to sign in).
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return [];
  const { data, error } = await supabase.from('projects').select(PROJECT).order('updated_at', { ascending: false });
  if (error) throw new Error(`Couldn’t load your projects: ${error.message}`);
  return (data as unknown as ProjectRow[]).map((row) => toProject(row, user.user?.id));
}

/** One project, or undefined if it doesn't exist or you're not in it (the page shows the same 404 for both). */
export async function getProject(id: string): Promise<Project | undefined> {
  if (isSample(id) || !hasSupabase) return demo.getProject(id);
  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return undefined;
  const { data, error } = await supabase.from('projects').select(PROJECT).eq('id', id).maybeSingle();
  if (error) throw new Error(`Couldn’t load the project: ${error.message}`);
  if (!data) return undefined;
  const project = toProject(data as unknown as ProjectRow, user.user?.id);
  if (project.role === 'Owner') {
    const { data: code } = await supabase.rpc('current_invite', { p_project: id });
    project.inviteCode = (code as string | null) ?? undefined;
  }
  return project;
}

export type InvitePreview = { code: string; project: { id: string; name: string }; from: Person; expired: boolean };

/** What an invite link shows before you join. Sample codes (tg3-…) show the sample project. */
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
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return null;
  const { data } = await supabase.from('profiles').select('name, avatar_url').eq('id', user.user.id).maybeSingle();
  return data ? { name: data.name as string, avatarUrl: (data.avatar_url as string | null) ?? null } : null;
}

function toProject(row: ProjectRow, me: string | undefined): Project {
  const members = [...row.project_members].sort((a, b) => a.slot - b.slot);
  const people = new Map(members.map((m) => [m.user_id, { name: m.profiles?.name ?? 'Former member', slot: slot(m.slot) }]));
  const mine = members.find((m) => m.user_id === me);
  const documents: DocumentSummary[] = [...row.documents]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map((d) => {
      const by = d.created_by ? people.get(d.created_by) : undefined;
      return { id: d.id, title: d.title, lastChange: by ? `${by.name} created the document` : 'Created', lastBy: by, drafts: 0, when: when(d.updated_at) };
    });
  // The card's page picture: a stable line and colour from the project's id.
  const seed = parseInt(row.id.slice(0, 2), 16);
  return {
    id: row.id,
    name: row.name,
    about: row.about,
    role: mine?.role === 'owner' ? 'Owner' : 'Member',
    members: members.map((m) => ({ ...people.get(m.user_id)!, role: m.role === 'owner' ? 'Owner' : 'Member' })),
    documents,
    reviews: [],
    policy: row.merge_policy,
    updated: when(row.updated_at),
    thumb: { slot: slot((seed % members.length) + 1), mark: (seed % 4) + 1 },
    live: true,
  };
}

/**
 * "Today, 2:10 PM", "Yesterday", "Monday", then "Dec 3". In the server's time
 * zone for now; showing each reader's own zone needs the time formatted in
 * the browser instead.
 */
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return `Today, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
