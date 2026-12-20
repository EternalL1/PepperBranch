-- Word files, phase 1: the original .docx of each version, kept in storage.
-- Run once in the Supabase SQL editor, after 20261224000000_conflicts.sql.

-- A private bucket. Files go in a folder named after their project
-- ("<project id>/<random>.docx"), and only that project's members can read
-- them or add to it. Files are never changed or deleted, only added.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 10485760, array['application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

-- The project a file belongs to, from its folder; null if the name isn't one of ours.
create function public.file_project(p_name text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create policy "files: members read" on storage.objects for select to authenticated
  using (bucket_id = 'files' and public.is_member(public.file_project(name)));
create policy "files: members add" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and public.is_member(public.file_project(name)));

-- The .docx a version was saved from, if any: its path in the bucket.
alter table public.versions add column file text check (char_length(file) <= 300);

-- create_document now takes the uploaded file too. It must be in this
-- project's folder and uploaded by you.
drop function public.create_document(uuid, text, jsonb);
create function public.create_document(p_project uuid, p_title text, p_content jsonb, p_file text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  doc uuid;
  t text := trim(coalesce(p_title, ''));
begin
  if auth.uid() is null or not public.is_member(p_project) then
    raise exception 'Only members of this project can add documents' using errcode = '42501';
  end if;
  if char_length(t) not between 1 and 200 then raise exception 'Give the document a title' using errcode = '22023'; end if;
  perform public.check_doc(p_content);
  if p_file is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'files' and o.name = p_file and public.file_project(o.name) = p_project and o.owner_id = auth.uid()::text
  ) then
    raise exception 'The file wasn''t uploaded' using errcode = '22023';
  end if;

  insert into public.documents (project_id, title, created_by) values (p_project, t, auth.uid()) returning id into doc;
  insert into public.versions (document_id, number, author_id, note, content, file) values (doc, 1, auth.uid(), 'First version', p_content, p_file);
  update public.projects set updated_at = now() where id = p_project;
  return doc;
end;
$$;

revoke execute on function public.create_document(uuid, text, jsonb, text) from public, anon;
grant execute on function public.create_document(uuid, text, jsonb, text) to authenticated;

-- Restoring a version brings its file back too.
create or replace function public.restore_version(p_version uuid) returns int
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

  perform 1 from public.documents where id = old.document_id for update;
  select id, number into newest, next_number from public.versions
  where document_id = old.document_id and draft_id is null order by number desc limit 1;
  if newest = old.id then raise exception 'This is already the current version' using errcode = '22023'; end if;

  insert into public.versions (document_id, parents, number, author_id, note, content, file)
  values (old.document_id, array[newest], next_number + 1, auth.uid(), 'Restore version ' || old.number, old.content, old.file);
  update public.documents set updated_at = now() where id = old.document_id;
  update public.projects set updated_at = now() where id = proj;
  return next_number + 1;
end;
$$;
