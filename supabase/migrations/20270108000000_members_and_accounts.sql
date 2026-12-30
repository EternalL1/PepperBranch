-- Removing and leaving, new invite links, renaming, and deleting your account.
-- Run once in the Supabase SQL editor, after 20270107000000_draft_check.sql,
-- before releasing the app that uses it. The app before it keeps working.

-- ── Someone who's no longer in a project can't change it ────────────────
-- Until now nobody could leave a project, so being a draft's author was
-- enough to change or merge it. Their drafts stay, in case they come back.

create or replace function public.writable_draft(p_draft uuid) returns public.drafts
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.drafts;
begin
  select * into r from public.drafts where id = p_draft and author_id = auth.uid();
  if r.id is null or not public.is_member(public.document_project(r.document_id)) then
    raise exception 'This isn''t your draft' using errcode = '42501';
  end if;
  if r.status not in ('open', 'sent_back') then raise exception 'This draft can''t be changed now' using errcode = '22023'; end if;
  return r;
end;
$$;

create or replace function public.withdraw_draft(p_draft uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.drafts set status = 'open', updated_at = now()
  where id = p_draft and author_id = auth.uid() and status = 'submitted' and public.is_member(public.document_project(document_id));
  if not found then raise exception 'This draft isn''t waiting for review' using errcode = '22023'; end if;
end;
$$;

create or replace function public.hold_draft(p_draft uuid, p_from uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see_draft(p_draft)
    or not public.is_member(public.document_project((select document_id from public.drafts where id = p_draft))) then
    raise exception 'There''s no such draft' using errcode = 'P0002';
  end if;
  perform 1 from public.documents where id = (select document_id from public.drafts where id = p_draft) for update;
  perform 1 from public.drafts where id = p_draft for update;
  if not exists (select 1 from public.drafts where id = p_draft and rev = any (p_from)) then
    raise exception 'The draft changed. Try again.' using errcode = '40001';
  end if;
end;
$$;

create or replace function public.save_draft(p_draft uuid, p_content jsonb, p_from uuid[], p_rev uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_doc(p_content);
  if not exists (
    select 1 from public.drafts where id = p_draft and author_id = auth.uid() and public.is_member(public.document_project(document_id))
  ) then
    raise exception 'This isn''t your draft' using errcode = '42501';
  end if;
  update public.drafts set working = p_content, rev = p_rev, updated_at = now()
  where id = p_draft and author_id = auth.uid() and status in ('open', 'sent_back') and rev = any (p_from);
  if not found then raise exception 'The draft changed. Try again.' using errcode = '40001'; end if;
end;
$$;

-- The forms from before 20270107000000_draft_check.sql don't check whether the
-- draft changed. Nothing calls them any more but the ones that do.
revoke execute on function public.save_draft(uuid, jsonb), public.save_draft_version(uuid, jsonb, text),
  public.upload_draft_version(uuid, jsonb, text, text), public.upload_draft_version(uuid, jsonb, text, text, uuid),
  public.update_draft(uuid, uuid, jsonb, text), public.merge_draft(uuid, uuid, jsonb, text) from authenticated;

-- ── Members and invite links ────────────────────────────────────────────

-- Turns off the project's invite links and makes a new one. Owners only.
create function public.new_invite(p_project uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(p_project) then raise exception 'Only the owner can invite people' using errcode = '42501'; end if;
  update public.invites set revoked = true where project_id = p_project and not revoked;
  return public.current_invite(p_project);
end;
$$;

-- Takes someone out of the project. The invite links stop working too, or
-- they could come straight back. What they merged stays. Owners only.
create function public.remove_member(p_project uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(p_project) then raise exception 'Only the owner can remove people' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'The owner can''t leave the project' using errcode = '22023'; end if;
  update public.invites set revoked = true where project_id = p_project and not revoked;
  delete from public.project_members where project_id = p_project and user_id = p_user;
end;
$$;

-- Take yourself out. The owner can't: the project would have nobody to run it.
create function public.leave_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_owner(p_project) then raise exception 'The owner can''t leave the project' using errcode = '22023'; end if;
  delete from public.project_members where project_id = p_project and user_id = auth.uid();
end;
$$;

-- ── Renaming ────────────────────────────────────────────────────────────

create function public.rename_project(p_project uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(p_project) then raise exception 'Only the owner can rename the project' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 120 then raise exception 'Give the project a name' using errcode = '22023'; end if;
  update public.projects set name = trim(p_name) where id = p_project;
end;
$$;

create function public.rename_document(p_document uuid, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(public.document_project(p_document)) then
    raise exception 'Only the project''s owner can rename a document' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 200 then raise exception 'Give the document a title' using errcode = '22023'; end if;
  update public.documents set title = trim(p_title) where id = p_document;
end;
$$;

-- Your own draft, while you can still change it.
create function public.rename_draft(p_draft uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.writable_draft(p_draft);
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 120 then raise exception 'Give the draft a name' using errcode = '22023'; end if;
  update public.drafts set name = trim(p_name) where id = p_draft;
end;
$$;

-- ── Deleting your account ───────────────────────────────────────────────

-- Merged drafts are part of a group's history, so they stay, without an author.
alter table public.drafts alter column author_id drop not null;
alter table public.drafts drop constraint drafts_author_id_fkey;
alter table public.drafts add constraint drafts_author_id_fkey foreign key (author_id) references public.profiles (id) on delete set null;

-- Two steps, like deleting a project, because only you may remove your files.
-- Step 1: your unmerged drafts go. Returns your files that nothing uses.
-- Refused while you own a project: deleting that is a choice of its own.
create function public.empty_account() returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from public.project_members where user_id = me and role = 'owner') then
    raise exception 'Delete the projects you own first' using errcode = '22023';
  end if;
  -- The drafts point at their own versions; let go of them first.
  update public.drafts set head_version_id = null, google_from = null where author_id = me and status <> 'merged';
  delete from public.versions v using public.drafts r where v.draft_id = r.id and r.author_id = me and r.status <> 'merged';
  delete from public.drafts where author_id = me and status <> 'merged';
  return array(
    select o.name from storage.objects o
    where o.bucket_id = 'files' and o.owner_id = me::text and not exists (select 1 from public.versions v where v.file = o.name)
  );
end;
$$;

-- Step 2: the account, with your profile, memberships and Google sign-in.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.empty_account();
  delete from auth.users where id = auth.uid();
end;
$$;

-- Storage only removes a file you can also see. This shows you your own unused
-- ones, only while removing them, also in projects you've left.
create policy "files: find your own unused ones to remove" on storage.objects for select to authenticated
  using (
    storage.allow_only_operation('storage.object.delete_many')
    and bucket_id = 'files'
    and owner_id = (select auth.uid())::text
    and not public.file_in_use(name)
  );
-- Checked as the database owner: once you've left, you can't see the versions that use your files.
alter policy "files: remove your own unused ones" on storage.objects
  using (bucket_id = 'files' and owner_id = (select auth.uid())::text and not public.file_in_use(name));

-- ── Forgot password ─────────────────────────────────────────────────────
-- Anyone could ask whether an email has an account, and 30 questions used up
-- the limit for everybody. The page now gives everyone the same answer.
drop function public.has_account(text);
drop table public.account_checks;

revoke execute on function public.new_invite(uuid), public.remove_member(uuid, uuid), public.leave_project(uuid), public.rename_project(uuid, text),
  public.rename_document(uuid, text), public.rename_draft(uuid, text), public.empty_account(), public.delete_account() from public, anon;
grant execute on function public.new_invite(uuid), public.remove_member(uuid, uuid), public.leave_project(uuid), public.rename_project(uuid, text),
  public.rename_document(uuid, text), public.rename_draft(uuid, text), public.empty_account(), public.delete_account() to authenticated;
