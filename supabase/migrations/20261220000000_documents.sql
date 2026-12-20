-- Step 1 of the backend: creating documents.
-- Run once in the Supabase SQL editor, after 20261219000000_init.sql.

-- A new document in a project, with its first main version (number 1) saved
-- under your name. Any member may create one. Returns the document's id.
-- p_content is the whole document: the Doc type in src/lib/versioning/types.ts,
-- a list of blocks. An empty list is a blank page.
create function public.create_document(p_project uuid, p_title text, p_content jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  doc uuid;
  t text := trim(coalesce(p_title, ''));
begin
  if auth.uid() is null or not public.is_member(p_project) then
    raise exception 'Only members of this project can add documents' using errcode = '42501';
  end if;
  if char_length(t) not between 1 and 200 then raise exception 'Give the document a title' using errcode = '22023'; end if;
  if jsonb_typeof(p_content) is distinct from 'array' then raise exception 'The document isn''t readable' using errcode = '22023'; end if;
  if jsonb_array_length(p_content) > 5000 or octet_length(p_content::text) > 2000000 then
    raise exception 'The document is too long' using errcode = '22023';
  end if;

  insert into public.documents (project_id, title, created_by) values (p_project, t, auth.uid()) returning id into doc;
  insert into public.versions (document_id, number, author_id, note, content) values (doc, 1, auth.uid(), 'First version', p_content);
  update public.projects set updated_at = now() where id = p_project;
  return doc;
end;
$$;

revoke execute on function public.create_document(uuid, text, jsonb) from public, anon;
grant execute on function public.create_document(uuid, text, jsonb) to authenticated;
