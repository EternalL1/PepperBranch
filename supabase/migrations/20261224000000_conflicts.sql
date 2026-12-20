-- Step 5 of the backend: settling conflicts.
-- Run once in the Supabase SQL editor, after 20261223000000_restore.sql.

-- Brings the newest main version into your draft once you've settled the
-- paragraphs you both changed. The app works out the settled text
-- (src/lib/versioning/merge.ts) and passes it in. It's saved as a version of
-- the draft with two parents, the draft's newest version and the main
-- version, and the draft now counts as started from that main version, so
-- it merges without conflicts. If the main document moved on since, this
-- refuses and you settle again.
create function public.update_draft(p_draft uuid, p_main uuid, p_content jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  newest uuid;
  newest_number int;
  v uuid;
begin
  r := public.writable_draft(p_draft);
  -- One change at a time per document, as with merging.
  perform 1 from public.documents where id = r.document_id for update;
  select id, number into newest, newest_number from public.versions
  where document_id = r.document_id and draft_id is null order by number desc limit 1;
  if newest is distinct from p_main then
    raise exception 'The main document changed. Try again.' using errcode = '40001';
  end if;
  if newest = r.base_version_id then raise exception 'Your draft is already up to date' using errcode = '22023'; end if;
  perform public.check_doc(p_content);

  insert into public.versions (document_id, parents, draft_id, author_id, note, content)
  values (r.document_id, array[coalesce(r.head_version_id, r.base_version_id), newest], r.id, r.author_id,
    'Brought in version ' || newest_number, p_content)
  returning id into v;
  update public.drafts set base_version_id = newest, head_version_id = v, working = null, updated_at = now() where id = p_draft;
  return v;
end;
$$;

revoke execute on function public.update_draft(uuid, uuid, jsonb) from public, anon;
grant execute on function public.update_draft(uuid, uuid, jsonb) to authenticated;
