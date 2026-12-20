-- Word files, phase 2: uploading your edited file into your draft.
-- Run once in the Supabase SQL editor, after 20261225000000_files.sql.

create index on public.versions (file);

-- Files in a draft are as private as the draft. You can read a file you
-- uploaded, or one that belongs to a version you can see (a main version, or
-- a draft that's yours or has been submitted). The versions rules decide that.
drop policy "files: members read" on storage.objects;
create policy "files: yours, or a version you can see" on storage.objects for select to authenticated
  using (
    bucket_id = 'files'
    and public.is_member(public.file_project(storage.objects.name))
    and (storage.objects.owner_id = auth.uid()::text or exists (select 1 from public.versions v where v.file = storage.objects.name))
  );

-- A new version of your draft from a Word file you uploaded. The app reads
-- the file and matches its paragraphs to the draft's, and passes in both.
create function public.upload_draft_version(p_draft uuid, p_content jsonb, p_file text, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  v uuid;
  n text := trim(coalesce(p_note, ''));
begin
  r := public.writable_draft(p_draft);
  perform public.check_doc(p_content);
  if char_length(n) not between 1 and 200 then raise exception 'Add a short note' using errcode = '22023'; end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'files' and o.name = p_file and o.owner_id = auth.uid()::text
      and public.file_project(o.name) = public.document_project(r.document_id)
  ) then
    raise exception 'The file wasn''t uploaded' using errcode = '22023';
  end if;
  insert into public.versions (document_id, parents, draft_id, author_id, note, content, file)
    values (r.document_id, array[coalesce(r.head_version_id, r.base_version_id)], r.id, auth.uid(), n, p_content, p_file)
    returning id into v;
  update public.drafts set head_version_id = v, working = null, updated_at = now() where id = r.id;
  return v;
end;
$$;

revoke execute on function public.upload_draft_version(uuid, jsonb, text, text) from public, anon;
grant execute on function public.upload_draft_version(uuid, jsonb, text, text) to authenticated;

-- Merging keeps the draft's file when the main document hasn't changed since
-- the draft started: the merged text is then the draft's own, so its file is
-- exactly right. Otherwise the new main version has no file yet (phase 3).
create or replace function public.merge_draft(p_draft uuid, p_main uuid, p_content jsonb) returns int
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
  head_file text;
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

  head := public.snapshot_draft(p_draft, 'Merged into the main document');
  if head is null then raise exception 'Write something in the draft first' using errcode = '22023'; end if;
  if newest = r.base_version_id then
    select file into head_file from public.versions where id = head and content = p_content;
  end if;

  insert into public.versions (document_id, parents, number, author_id, note, content, file)
  values (r.document_id, array[newest, head], next_number + 1, r.author_id, left(r.name, 200), p_content, head_file);
  update public.drafts set status = 'merged', updated_at = now() where id = p_draft;
  update public.documents set updated_at = now() where id = r.document_id;
  update public.projects set updated_at = now() where id = proj;
  return next_number + 1;
end;
$$;
