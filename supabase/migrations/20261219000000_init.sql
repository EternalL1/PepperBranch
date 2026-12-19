-- PepperBranch: the first schema.
--
-- Run once on a new Supabase project (SQL editor → paste → Run), or with
-- `npx supabase db push` once the CLI is linked to the project.
--
-- Rules this follows (APP_REQUIREMENTS.md, "Security"):
--   * Row level security on every table: you only ever see projects you're in.
--   * Nobody writes to the tables directly. Every change goes through one of
--     the functions at the bottom, which check who you are and what you may do.
--     The only exception is your own profile's name and picture.
--   * Versions are never edited or deleted: history is append-only.

-- ── Tables ──────────────────────────────────────────────────────────────

-- One per account, made the moment the account is (see on_auth_user_created).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  about text not null default '' check (char_length(about) <= 300),
  -- Who can merge into the main document: anyone, or only the owner after a review.
  merge_policy text not null default 'anyone' check (merge_policy in ('anyone', 'owner')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  -- Join order, 1 for the owner. Picks the member's colour (theme.css --author-1…6, cycling).
  slot int not null check (slot >= 1),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id),
  unique (project_id, slot)
);
create index on public.project_members (user_id);

-- Invite links: /join/<code>. They last 7 days, and the owner can turn them off.
create table public.invites (
  code text primary key,
  project_id uuid not null references public.projects (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.invites (project_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.documents (project_id);

-- Every saved version of a document, as a graph (src/lib/versioning/graph.ts):
-- `parents` is empty for the first version, one id for a normal save, two for a merge.
-- `draft_id` is the draft it was saved in, or null for the main document.
create table public.versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  parents uuid[] not null default '{}',
  draft_id uuid,
  -- Main versions are numbered 1, 2, 3… per document; draft versions have no number.
  number int,
  author_id uuid references public.profiles (id) on delete set null,
  note text not null default '' check (char_length(note) <= 200),
  -- The whole document at this version: the Doc type in src/lib/versioning/types.ts.
  content jsonb not null,
  created_at timestamptz not null default now(),
  unique (document_id, number)
);
create index on public.versions (document_id, created_at desc);

-- A person's private copy of a document, started from one main version.
create table public.drafts (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 120),
  base_version_id uuid not null references public.versions (id),
  -- The draft's newest saved version; null until its first save.
  head_version_id uuid references public.versions (id),
  -- open: being written, private to its author. submitted: waiting for the owner.
  -- sent_back: the owner returned it with a note. merged: in the main document.
  status text not null default 'open' check (status in ('open', 'submitted', 'sent_back', 'merged')),
  review_note text not null default '' check (char_length(review_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.drafts (document_id);
create index on public.drafts (author_id);
-- Versions and drafts point at each other, so this one is added once both exist.
alter table public.versions add constraint versions_draft_id_fkey foreign key (draft_id) references public.drafts (id) on delete cascade;
create index on public.versions (draft_id);

-- ── Who may see what ────────────────────────────────────────────────────
-- These read the membership table as the database owner, so the rules
-- below can use them without the rules on project_members getting in the way.

create function public.is_member(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.project_members m where m.project_id = p and m.user_id = auth.uid());
$$;

create function public.is_owner(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.project_members m where m.project_id = p and m.user_id = auth.uid() and m.role = 'owner');
$$;

create function public.document_project(d uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select project_id from public.documents where id = d;
$$;

-- A draft is private while its author writes it; members see it once it's submitted or merged.
create function public.can_see_draft(d uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.drafts r
    where r.id = d and (r.author_id = auth.uid() or (r.status <> 'open' and public.is_member(public.document_project(r.document_id))))
  );
$$;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.invites enable row level security;
alter table public.documents enable row level security;
alter table public.versions enable row level security;
alter table public.drafts enable row level security;

-- You, and anyone you share a project with.
create policy "profiles: self and co-members" on public.profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from public.project_members mine join public.project_members theirs on theirs.project_id = mine.project_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  )
);
-- The one direct write: your own name and picture.
create policy "profiles: edit your own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "projects: members" on public.projects for select to authenticated using (public.is_member(id));
create policy "members: members" on public.project_members for select to authenticated using (public.is_member(project_id));
create policy "invites: owners" on public.invites for select to authenticated using (public.is_owner(project_id));
create policy "documents: members" on public.documents for select to authenticated using (public.is_member(project_id));
create policy "drafts: visible ones" on public.drafts for select to authenticated using (public.can_see_draft(id));
create policy "versions: main, or a draft you can see" on public.versions for select to authenticated using (
  public.is_member(public.document_project(document_id)) and (draft_id is null or public.can_see_draft(draft_id))
);

-- Only what the app needs; no direct inserts or deletes for anyone.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant update (name, avatar_url) on public.profiles to authenticated;

-- ── New accounts ────────────────────────────────────────────────────────

-- The profile starts with the email's first part as the name ("ana.tester" → "Ana Tester"); you can change it.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(initcap(replace(replace(split_part(new.email, '@', 1), '.', ' '), '_', ' ')), ''), 'New member'));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ── Changes: every write goes through one of these ─────────────────────

-- A new project, with you as its owner (colour slot 1).
create function public.create_project(p_name text, p_about text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_name, ''))) = 0 then raise exception 'Give the project a name' using errcode = '22023'; end if;
  insert into public.projects (name, about, created_by) values (trim(p_name), trim(coalesce(p_about, '')), auth.uid()) returning id into new_id;
  insert into public.project_members (project_id, user_id, role, slot) values (new_id, auth.uid(), 'owner', 1);
  return new_id;
end;
$$;

-- The project's current invite link, made if there isn't a working one. Owners only.
create function public.current_invite(p_project uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  found text;
begin
  if not public.is_owner(p_project) then raise exception 'Only the owner can invite people' using errcode = '42501'; end if;
  select code into found from public.invites
  where project_id = p_project and not revoked and expires_at > now() + interval '1 day'
  order by created_at desc limit 1;
  if found is not null then return found; end if;
  found := lower(substr(md5(gen_random_uuid()::text), 1, 4) || '-' || substr(md5(gen_random_uuid()::text), 1, 4));
  insert into public.invites (code, project_id, created_by) values (found, p_project, auth.uid());
  return found;
end;
$$;

-- What the join page shows before you're a member: the project, who invited you, and whether the link still works.
create function public.invite_preview(p_code text) returns table (project_id uuid, project_name text, from_name text, from_slot int, expired boolean)
language sql stable security definer set search_path = '' as $$
  select i.project_id, p.name, coalesce(pr.name, 'A member'), coalesce(m.slot, 1), (i.revoked or i.expires_at <= now())
  from public.invites i
  join public.projects p on p.id = i.project_id
  left join public.profiles pr on pr.id = i.created_by
  left join public.project_members m on m.project_id = i.project_id and m.user_id = i.created_by
  where i.code = p_code;
$$;
-- Join from an invite link. Joining twice is fine: you stay a member, with your colour.
create function public.join_project(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invites;
  next_slot int;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into inv from public.invites where code = p_code;
  if not found then raise exception 'No such invite' using errcode = 'P0002'; end if;
  if public.is_member(inv.project_id) then return inv.project_id; end if;
  if inv.revoked or inv.expires_at <= now() then raise exception 'This invite has expired' using errcode = '22023'; end if;
  -- Lock the project's members so two people joining at once get different colours.
  perform 1 from public.projects where id = inv.project_id for update;
  select coalesce(max(slot), 0) + 1 into next_slot from public.project_members where project_id = inv.project_id;
  insert into public.project_members (project_id, user_id, role, slot) values (inv.project_id, auth.uid(), 'member', next_slot);
  update public.projects set updated_at = now() where id = inv.project_id;
  return inv.project_id;
end;
$$;

-- Who can merge into the main document. Owners only.
create function public.set_merge_policy(p_project uuid, p_policy text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(p_project) then raise exception 'Only the owner can change this' using errcode = '42501'; end if;
  if p_policy not in ('anyone', 'owner') then raise exception 'Unknown policy' using errcode = '22023'; end if;
  update public.projects set merge_policy = p_policy, updated_at = now() where id = p_project;
end;
$$;

-- Anyone signed in may call these; each one checks for itself what you're allowed to do.
revoke execute on function public.create_project(text, text), public.current_invite(uuid), public.set_merge_policy(uuid, text), public.join_project(text), public.invite_preview(text),
  public.is_member(uuid), public.is_owner(uuid), public.document_project(uuid), public.can_see_draft(uuid) from public, anon;
grant execute on function public.create_project(text, text), public.current_invite(uuid), public.set_merge_policy(uuid, text), public.join_project(text), public.invite_preview(text) to authenticated;
grant execute on function public.invite_preview(text) to anon;
grant execute on function public.is_member(uuid), public.is_owner(uuid), public.document_project(uuid), public.can_see_draft(uuid) to authenticated;
