-- Deleting a draft. Run once in the Supabase SQL editor, after
-- 20261229000000_upload_version_id.sql.
--
-- Only your own draft, and only while you can still change it (open, or sent
-- back): a submitted one is withdrawn first, and a merged one is part of the
-- main document's history. Its versions go with it. Returns the Word files
-- those versions were saved from, so the app can remove them from storage.
create function public.delete_draft(p_draft uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  gone text[];
begin
  r := public.writable_draft(p_draft);
  select coalesce(array_agg(v.file) filter (where v.file is not null), '{}') into gone
    from public.versions v where v.draft_id = r.id;
  -- The draft points at its own versions; let go of them first.
  update public.drafts set head_version_id = null, google_from = null where id = r.id;
  delete from public.versions where draft_id = r.id;
  delete from public.drafts where id = r.id;
  -- Only files no version still uses (another version could share one).
  return array(select f from unnest(gone) f where not exists (select 1 from public.versions v where v.file = f));
end;
$$;

revoke execute on function public.delete_draft(uuid) from public, anon;
grant execute on function public.delete_draft(uuid) to authenticated;

-- Removing your own uploaded files once no version uses them (a deleted
-- draft's). Files that belong to a version can't be removed this way.
create policy "files: remove your own unused ones" on storage.objects for delete to authenticated
  using (
    bucket_id = 'files'
    and owner_id = auth.uid()::text
    and not exists (select 1 from public.versions v where v.file = storage.objects.name)
  );
