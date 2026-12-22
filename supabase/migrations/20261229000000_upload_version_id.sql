-- The browser names the version it uploads, so it can keep the file's index
-- under that version and open your changes without downloading it back.
-- A random id from the browser can only clash with an existing one by
-- design, never by chance; a clash just fails the insert.
create function public.upload_draft_version(p_draft uuid, p_content jsonb, p_file text, p_note text, p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  v uuid;
  n text := trim(coalesce(p_note, ''));
begin
  if p_id is null then raise exception 'Name the version' using errcode = '22023'; end if;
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
  insert into public.versions (id, document_id, parents, draft_id, author_id, note, content, file)
    values (p_id, r.document_id, array[coalesce(r.head_version_id, r.base_version_id)], r.id, auth.uid(), n, p_content, p_file)
    returning id into v;
  update public.drafts set head_version_id = v, working = null, updated_at = now() where id = r.id;
  return v;
end;
$$;

revoke execute on function public.upload_draft_version(uuid, jsonb, text, text, uuid) from public, anon;
grant execute on function public.upload_draft_version(uuid, jsonb, text, text, uuid) to authenticated;

-- The old form makes its own id, through the new one, so the two can't drift apart.
create or replace function public.upload_draft_version(p_draft uuid, p_content jsonb, p_file text, p_note text) returns uuid
language sql security definer set search_path = '' as $$
  select public.upload_draft_version(p_draft, p_content, p_file, p_note, gen_random_uuid());
$$;
