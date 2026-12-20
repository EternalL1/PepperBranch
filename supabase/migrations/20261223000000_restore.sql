-- Step 4 of the backend: restoring an older main version from History.
-- Run once in the Supabase SQL editor, after 20261222000000_review.sql.

-- Saves an older main version's text as the newest main version. Nothing is
-- deleted: the versions in between stay in the history. Whoever may merge
-- may restore: any member, or only the owner when the project has reviews on.
create function public.restore_version(p_version uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  old public.versions;
  proj uuid;
  policy text;
  newest uuid;
  next_number int;
begin
  select * into old from public.versions where id = p_version and draft_id is null;
  if old.id is null then raise exception 'There''s no such version' using errcode = 'P0002'; end if;
  proj := public.document_project(old.document_id);
  select merge_policy into policy from public.projects where id = proj;
  if not public.is_member(proj) or (policy = 'owner' and not public.is_owner(proj)) then
    raise exception 'Only the project owner can restore versions' using errcode = '42501';
  end if;

  -- One change to the main document at a time.
  perform 1 from public.documents where id = old.document_id for update;
  select id, number into newest, next_number from public.versions
  where document_id = old.document_id and draft_id is null order by number desc limit 1;
  if newest = old.id then raise exception 'This is already the current version' using errcode = '22023'; end if;

  insert into public.versions (document_id, parents, number, author_id, note, content)
  values (old.document_id, array[newest], next_number + 1, auth.uid(), 'Restore version ' || old.number, old.content);
  update public.documents set updated_at = now() where id = old.document_id;
  update public.projects set updated_at = now() where id = proj;
  return next_number + 1;
end;
$$;

revoke execute on function public.restore_version(uuid) from public, anon;
grant execute on function public.restore_version(uuid) to authenticated;
