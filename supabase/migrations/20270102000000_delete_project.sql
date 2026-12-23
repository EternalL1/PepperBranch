-- Deleting a project. Run once in the Supabase SQL editor, after
-- 20270101000000_delete_document.sql.
--
-- Two steps, because only a project's owner may remove its files from
-- storage, and once the project is gone it has no owner: empty it, let the
-- app remove the files, then delete it. Stopping halfway is safe: run it again.

-- Step 1: every document, version and draft goes. Returns all the files in
-- the project's folder, including uploads no version ever used.
create function public.empty_project(p_project uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(p_project) then
    raise exception 'Only the project''s owner can delete it' using errcode = '42501';
  end if;
  -- Drafts first: they point at the versions they started from.
  delete from public.drafts r using public.documents d where d.id = r.document_id and d.project_id = p_project;
  delete from public.documents where project_id = p_project;
  return array(select o.name from storage.objects o where o.bucket_id = 'files' and public.file_project(o.name) = p_project);
end;
$$;

-- Step 2: the project itself, with its members and invite links. Refused
-- while it still has documents, such as one a member added in between.
create function public.delete_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(p_project) then
    raise exception 'Only the project''s owner can delete it' using errcode = '42501';
  end if;
  -- Nobody can add a document while this looks.
  perform 1 from public.projects where id = p_project for update;
  if exists (select 1 from public.documents where project_id = p_project) then
    raise exception 'The project still has documents' using errcode = '22023';
  end if;
  delete from public.projects where id = p_project;
end;
$$;

revoke execute on function public.empty_project(uuid), public.delete_project(uuid) from public, anon;
grant execute on function public.empty_project(uuid), public.delete_project(uuid) to authenticated;
