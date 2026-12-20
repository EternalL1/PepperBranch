-- Step 2 of the backend: drafts and saving versions.
-- Run once in the Supabase SQL editor, after 20261220000000_documents.sql.

-- What you're writing right now: autosaved as you type, without making a
-- version each time. Null until the first autosave (the draft then reads
-- the version it started from, or its newest saved version).
alter table public.drafts add column working jsonb;

-- A document's content is a list of blocks (src/lib/versioning/types.ts), not too big.
create function public.check_doc(p_content jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(p_content) is distinct from 'array' then raise exception 'The document isn''t readable' using errcode = '22023'; end if;
  if jsonb_array_length(p_content) > 5000 or octet_length(p_content::text) > 2000000 then
    raise exception 'The document is too long' using errcode = '22023';
  end if;
end;
$$;

-- Your draft, if you may write in it: yours, and not waiting for review or merged.
create function public.writable_draft(p_draft uuid) returns public.drafts
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.drafts;
begin
  select * into r from public.drafts where id = p_draft and author_id = auth.uid();
  if r.id is null then raise exception 'This isn''t your draft' using errcode = '42501'; end if;
  if r.status not in ('open', 'sent_back') then raise exception 'This draft can''t be changed now' using errcode = '22023'; end if;
  return r;
end;
$$;

-- Start your own draft of a document, from its newest main version. Any member may.
create function public.start_draft(p_document uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d uuid;
  base uuid;
  n text := trim(coalesce(p_name, ''));
begin
  if auth.uid() is null or not public.is_member(public.document_project(p_document)) then
    raise exception 'Only members of this project can write in it' using errcode = '42501';
  end if;
  if char_length(n) not between 1 and 120 then raise exception 'Give the draft a name' using errcode = '22023'; end if;
  select id into base from public.versions where document_id = p_document and draft_id is null order by number desc limit 1;
  if base is null then raise exception 'The document has no main version' using errcode = 'P0002'; end if;
  insert into public.drafts (document_id, author_id, name, base_version_id) values (p_document, auth.uid(), n, base) returning id into d;
  return d;
end;
$$;

-- Autosave: keeps what you're writing, without making a version.
create function public.save_draft(p_draft uuid, p_content jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.writable_draft(p_draft);
  perform public.check_doc(p_content);
  update public.drafts set working = p_content, updated_at = now() where id = p_draft;
end;
$$;

-- "Save version": a named version in your draft, after the one before it. Returns its id.
create function public.save_draft_version(p_draft uuid, p_content jsonb, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  v uuid;
  n text := trim(coalesce(p_note, ''));
begin
  r := public.writable_draft(p_draft);
  perform public.check_doc(p_content);
  if char_length(n) not between 1 and 200 then raise exception 'Add a short note' using errcode = '22023'; end if;
  insert into public.versions (document_id, parents, draft_id, author_id, note, content)
    values (r.document_id, array[coalesce(r.head_version_id, r.base_version_id)], r.id, auth.uid(), n, p_content)
    returning id into v;
  update public.drafts set head_version_id = v, working = p_content, updated_at = now() where id = r.id;
  return v;
end;
$$;

revoke execute on function public.check_doc(jsonb), public.writable_draft(uuid), public.start_draft(uuid, text),
  public.save_draft(uuid, jsonb), public.save_draft_version(uuid, jsonb, text) from public, anon;
grant execute on function public.start_draft(uuid, text), public.save_draft(uuid, jsonb), public.save_draft_version(uuid, jsonb, text) to authenticated;
