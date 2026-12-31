-- A limit on each project's files, and handing a project to another member.
-- Run once in the Supabase SQL editor, after 20270108000000_members_and_accounts.sql,
-- before releasing the app that uses it. The app before it keeps working.

-- ── Room for files ──────────────────────────────────────────────────────
-- Supabase's free plan stores 1 GB for everyone together, and one project
-- could fill it. Change the limit here and in src/lib/projectFull.ts.

-- Whether the project's files have reached 50 MB. False if you aren't in it.
-- Counts what's stored already, so the last file may go over by its own size.
create function public.project_full(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member(p_project) and coalesce((
    select sum((o.metadata->>'size')::bigint) from storage.objects o
    where o.bucket_id = 'files' and o.name like p_project::text || '/%'
  ), 0) >= 50 * 1024 * 1024;
$$;

revoke execute on function public.project_full(uuid) from public, anon;
grant execute on function public.project_full(uuid) to authenticated;

alter policy "files: members add" on storage.objects
  with check (
    bucket_id = 'files'
    and public.is_member(public.file_project(name))
    and not public.project_full(public.file_project(name))
  );

-- ── A new owner ─────────────────────────────────────────────────────────

-- The owner makes another member the owner, and becomes a member.
create function public.make_owner(p_project uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- One change of owner at a time, or two could both go through.
  perform 1 from public.projects where id = p_project for update;
  if not public.is_owner(p_project) then raise exception 'Only the owner can choose a new owner' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You already own this project' using errcode = '22023'; end if;
  update public.project_members set role = 'owner' where project_id = p_project and user_id = p_user;
  if not found then raise exception 'They''re no longer in this project' using errcode = 'P0002'; end if;
  update public.project_members set role = 'member' where project_id = p_project and user_id = auth.uid();
end;
$$;

revoke execute on function public.make_owner(uuid, uuid) from public, anon;
grant execute on function public.make_owner(uuid, uuid) to authenticated;

-- Someone could be made the owner in the moment they leave or delete their
-- account, and the project would have nobody to run it. Both now hold on to
-- the membership first. Otherwise as in 20270108000000_members_and_accounts.sql.
create or replace function public.leave_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.project_members where project_id = p_project and user_id = auth.uid() for update;
  if public.is_owner(p_project) then raise exception 'The owner can''t leave the project' using errcode = '22023'; end if;
  delete from public.project_members where project_id = p_project and user_id = auth.uid();
end;
$$;

create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.project_members where user_id = auth.uid() for update;
  perform public.empty_account();
  delete from auth.users where id = auth.uid();
end;
$$;
