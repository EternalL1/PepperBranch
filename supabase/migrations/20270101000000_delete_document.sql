-- Deleting a document. Run once in the Supabase SQL editor, after
-- 20261231000000_has_account.sql.
--
-- Only the project's owner, because it takes everyone's work on it: every
-- version, and every draft, private ones included. Returns the Word files
-- those versions were saved from, so the app can remove them from storage.
create function public.delete_document(p_document uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  proj uuid := public.document_project(p_document);
  gone text[];
begin
  if proj is null or not public.is_owner(proj) then
    raise exception 'Only the project''s owner can delete a document' using errcode = '42501';
  end if;
  select coalesce(array_agg(distinct v.file) filter (where v.file is not null), '{}') into gone
    from public.versions v where v.document_id = p_document;
  -- Drafts first: they point at the versions they started from.
  delete from public.drafts where document_id = p_document;
  delete from public.documents where id = p_document;
  update public.projects set updated_at = now() where id = proj;
  -- Only files no version still uses.
  return array(select f from unnest(gone) f where not exists (select 1 from public.versions v where v.file = f));
end;
$$;

revoke execute on function public.delete_document(uuid) from public, anon;
grant execute on function public.delete_document(uuid) to authenticated;

-- The owner may remove files that members uploaded, once no version uses
-- them. Checked as the database owner: a member's private draft is hidden
-- from the project's owner, but its files are still in use.
create function public.file_in_use(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.versions where file = p_name);
$$;

revoke execute on function public.file_in_use(text) from public, anon;
grant execute on function public.file_in_use(text) to authenticated;

create policy "files: owner removes unused ones" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and public.is_owner(public.file_project(name)) and not public.file_in_use(name));
