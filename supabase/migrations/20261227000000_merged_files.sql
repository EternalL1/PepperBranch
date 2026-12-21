-- Word files, phase 3: merged versions get a merged file.
-- Run once in the Supabase SQL editor, after 20261226000000_draft_files.sql.

-- True if p_file is a file you uploaded to this project's folder.
create function public.own_file(p_file text, p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from storage.objects o
    where o.bucket_id = 'files' and o.name = p_file and o.owner_id = auth.uid()::text and public.file_project(o.name) = p_project
  );
$$;
revoke execute on function public.own_file(text, uuid) from public, anon;

-- Merging now takes the file the app built for the merged text. Without one,
-- it keeps the draft's file when the main document hasn't changed since the
-- draft started, as before.
drop function public.merge_draft(uuid, uuid, jsonb);
create function public.merge_draft(p_draft uuid, p_main uuid, p_content jsonb, p_file text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  proj uuid;
  policy text;
  owner boolean;
  mine boolean;
  newest uuid;
  next_number int;
  head uuid;
  merged_file text := p_file;
begin
  select * into r from public.drafts where id = p_draft;
  if r.id is null then raise exception 'There''s no such draft' using errcode = 'P0002'; end if;
  proj := public.document_project(r.document_id);
  perform 1 from public.documents where id = r.document_id for update;
  select merge_policy into policy from public.projects where id = proj;
  owner := public.is_owner(proj);
  mine := r.author_id = auth.uid();

  if r.status = 'merged' then raise exception 'This draft is already merged' using errcode = '22023'; end if;
  if not ((owner and (r.status = 'submitted' or mine)) or (mine and policy = 'anyone')) then
    raise exception 'Only the project owner can merge this draft' using errcode = '42501';
  end if;

  select id, number into newest, next_number from public.versions
  where document_id = r.document_id and draft_id is null order by number desc limit 1;
  if newest is distinct from p_main then
    raise exception 'The main document changed. Try again.' using errcode = '40001';
  end if;
  perform public.check_doc(p_content);
  if p_file is not null and not public.own_file(p_file, proj) then
    raise exception 'The file wasn''t uploaded' using errcode = '22023';
  end if;

  head := public.snapshot_draft(p_draft, 'Merged into the main document');
  if head is null then raise exception 'Write something in the draft first' using errcode = '22023'; end if;
  if merged_file is null and newest = r.base_version_id then
    select file into merged_file from public.versions where id = head and content = p_content;
  end if;

  insert into public.versions (document_id, parents, number, author_id, note, content, file)
  values (r.document_id, array[newest, head], next_number + 1, r.author_id, left(r.name, 200), p_content, merged_file);
  update public.drafts set status = 'merged', updated_at = now() where id = p_draft;
  update public.documents set updated_at = now() where id = r.document_id;
  update public.projects set updated_at = now() where id = proj;
  return next_number + 1;
end;
$$;

revoke execute on function public.merge_draft(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.merge_draft(uuid, uuid, jsonb, text) to authenticated;

-- Settling conflicts also saves the settled file, so your draft's Download
-- .docx gives you the settled text to keep editing.
drop function public.update_draft(uuid, uuid, jsonb);
create function public.update_draft(p_draft uuid, p_main uuid, p_content jsonb, p_file text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  newest uuid;
  newest_number int;
  v uuid;
begin
  r := public.writable_draft(p_draft);
  perform 1 from public.documents where id = r.document_id for update;
  select id, number into newest, newest_number from public.versions
  where document_id = r.document_id and draft_id is null order by number desc limit 1;
  if newest is distinct from p_main then
    raise exception 'The main document changed. Try again.' using errcode = '40001';
  end if;
  if newest = r.base_version_id then raise exception 'Your draft is already up to date' using errcode = '22023'; end if;
  perform public.check_doc(p_content);
  if p_file is not null and not public.own_file(p_file, public.document_project(r.document_id)) then
    raise exception 'The file wasn''t uploaded' using errcode = '22023';
  end if;

  insert into public.versions (document_id, parents, draft_id, author_id, note, content, file)
  values (r.document_id, array[coalesce(r.head_version_id, r.base_version_id), newest], r.id, r.author_id,
    'Brought in version ' || newest_number, p_content, p_file)
  returning id into v;
  update public.drafts set base_version_id = newest, head_version_id = v, working = null, updated_at = now() where id = p_draft;
  return v;
end;
$$;

revoke execute on function public.update_draft(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.update_draft(uuid, uuid, jsonb, text) to authenticated;
