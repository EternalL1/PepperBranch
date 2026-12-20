-- Step 3 of the backend: submitting a draft, the owner's review, and merging.
-- Run once in the Supabase SQL editor, after 20261221000000_drafts.sql.

-- Keeps what you've written as a version of the draft, if it differs from the
-- newest one, and clears the autosave. Returns the draft's newest version, or
-- null if nothing was ever written in it.
create function public.snapshot_draft(p_draft uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  latest jsonb;
  v uuid;
begin
  select * into r from public.drafts where id = p_draft for update;
  if r.working is not null then
    select content into latest from public.versions where id = coalesce(r.head_version_id, r.base_version_id);
    if r.working is distinct from latest then
      perform public.check_doc(r.working);
      insert into public.versions (document_id, parents, draft_id, author_id, note, content)
      values (r.document_id, array[coalesce(r.head_version_id, r.base_version_id)], r.id, r.author_id, p_note, r.working)
      returning id into v;
      r.head_version_id := v;
    end if;
  end if;
  update public.drafts set head_version_id = r.head_version_id, working = null, updated_at = now() where id = p_draft;
  return r.head_version_id;
end;
$$;

-- Submit your draft for the owner's review. It's locked until they decide or you withdraw it.
create function public.submit_draft(p_draft uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.writable_draft(p_draft);
  if public.snapshot_draft(p_draft, 'Submitted for review') is null then
    raise exception 'Write something in the draft first' using errcode = '22023';
  end if;
  update public.drafts set status = 'submitted', review_note = '', updated_at = now() where id = p_draft;
end;
$$;

-- Take your draft back from review to keep writing.
create function public.withdraw_draft(p_draft uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.drafts set status = 'open', updated_at = now()
  where id = p_draft and author_id = auth.uid() and status = 'submitted';
  if not found then raise exception 'This draft isn''t waiting for review' using errcode = '22023'; end if;
end;
$$;

-- The owner returns a submitted draft to its author with a note on what to change.
create function public.send_back_draft(p_draft uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
  n text := trim(coalesce(p_note, ''));
begin
  select * into r from public.drafts where id = p_draft;
  if r.id is null or not public.is_owner(public.document_project(r.document_id)) then
    raise exception 'Only the project owner can review drafts' using errcode = '42501';
  end if;
  if r.status <> 'submitted' then raise exception 'This draft isn''t waiting for review' using errcode = '22023'; end if;
  if char_length(n) not between 1 and 500 then raise exception 'Say what to change, in under 500 characters' using errcode = '22023'; end if;
  update public.drafts set status = 'sent_back', review_note = n, updated_at = now() where id = p_draft;
end;
$$;

-- Merge a draft into the main document as its next version.
--
-- The app works out the merged text (src/lib/versioning/merge.ts) from the
-- main version `p_main` and passes it in; if the main document has moved on
-- since, this refuses and the app merges again. Who may merge:
--   the owner: any submitted draft, or their own draft;
--   the author: their own draft, when the project lets anyone merge.
-- Passing the text in trusts whoever may merge with it, as they could
-- write the same text in their draft anyway.
create function public.merge_draft(p_draft uuid, p_main uuid, p_content jsonb) returns int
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
begin
  select * into r from public.drafts where id = p_draft;
  if r.id is null then raise exception 'There''s no such draft' using errcode = 'P0002'; end if;
  proj := public.document_project(r.document_id);
  -- One merge at a time per document.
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

  insert into public.versions (document_id, parents, number, author_id, note, content)
  values (r.document_id, array[newest, head], next_number + 1, r.author_id, left(r.name, 200), p_content);
  update public.drafts set status = 'merged', updated_at = now() where id = p_draft;
  update public.documents set updated_at = now() where id = r.document_id;
  update public.projects set updated_at = now() where id = proj;
  return next_number + 1;
end;
$$;

revoke execute on function public.snapshot_draft(uuid, text), public.submit_draft(uuid), public.withdraw_draft(uuid),
  public.send_back_draft(uuid, text), public.merge_draft(uuid, uuid, jsonb) from public, anon;
grant execute on function public.submit_draft(uuid), public.withdraw_draft(uuid), public.send_back_draft(uuid, text),
  public.merge_draft(uuid, uuid, jsonb) to authenticated;
