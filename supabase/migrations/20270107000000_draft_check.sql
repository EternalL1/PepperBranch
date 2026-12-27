-- Stops a draft open in two tabs, or on two devices, from overwriting itself.
-- Run once in the Supabase SQL editor, after 20270106000000_remove_members_files.sql,
-- before releasing the app that uses it. The app before it keeps working.
--
-- Every change to a draft gives it a new `rev`. Whoever saves says which rev
-- they started from; if it isn't the draft's rev anymore, nothing is saved
-- and they get 40001 (compare-and-swap).

alter table public.drafts add column rev uuid not null default gen_random_uuid();

-- Gives a draft a new rev whenever what it says or its status changes, unless
-- the change names its own.
create function public.new_draft_rev() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.rev := gen_random_uuid();
  return new;
end;
$$;
revoke execute on function public.new_draft_rev() from public, anon, authenticated;

create trigger new_draft_rev before update on public.drafts for each row
when (
  new.rev = old.rev
  and (new.working, new.head_version_id, new.base_version_id, new.status)
    is distinct from (old.working, old.head_version_id, old.base_version_id, old.status)
)
execute function public.new_draft_rev();

-- Holds a draft until the end of the change, if it's still at one of p_from.
-- The document is held first, as merging does, so the two can't wait on each other.
-- Only the functions below may call it; the ones they hand over to check who you are.
create function public.hold_draft(p_draft uuid, p_from uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see_draft(p_draft) then raise exception 'There''s no such draft' using errcode = 'P0002'; end if;
  perform 1 from public.documents where id = (select document_id from public.drafts where id = p_draft) for update;
  perform 1 from public.drafts where id = p_draft for update;
  if not exists (select 1 from public.drafts where id = p_draft and rev = any (p_from)) then
    raise exception 'The draft changed. Try again.' using errcode = '40001';
  end if;
end;
$$;
revoke execute on function public.hold_draft(uuid, uuid[]) from public, anon, authenticated;

-- Autosave. The browser names the new rev, so if the reply gets lost it still
-- knows what its own save was called: p_from has every rev it could be at.
create function public.save_draft(p_draft uuid, p_content jsonb, p_from uuid[], p_rev uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_doc(p_content);
  update public.drafts set working = p_content, rev = p_rev, updated_at = now()
  where id = p_draft and author_id = auth.uid() and status in ('open', 'sent_back') and rev = any (p_from);
  if found then return; end if;
  if not exists (select 1 from public.drafts where id = p_draft and author_id = auth.uid()) then
    raise exception 'This isn''t your draft' using errcode = '42501';
  end if;
  raise exception 'The draft changed. Try again.' using errcode = '40001';
end;
$$;

-- The rest check the rev, then do what they did before.
create function public.save_draft_version(p_draft uuid, p_content jsonb, p_note text, p_from uuid[], p_rev uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
begin
  perform public.hold_draft(p_draft, p_from);
  v := public.save_draft_version(p_draft, p_content, p_note);
  update public.drafts set rev = p_rev where id = p_draft;
  return v;
end;
$$;

create function public.upload_draft_version(p_draft uuid, p_content jsonb, p_file text, p_note text, p_id uuid, p_from uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hold_draft(p_draft, array[p_from]);
  return public.upload_draft_version(p_draft, p_content, p_file, p_note, p_id);
end;
$$;

create function public.update_draft(p_draft uuid, p_main uuid, p_content jsonb, p_file text, p_from uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hold_draft(p_draft, array[p_from]);
  return public.update_draft(p_draft, p_main, p_content, p_file);
end;
$$;

create function public.merge_draft(p_draft uuid, p_main uuid, p_content jsonb, p_file text, p_from uuid) returns int
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hold_draft(p_draft, array[p_from]);
  return public.merge_draft(p_draft, p_main, p_content, p_file);
end;
$$;

revoke execute on function public.save_draft(uuid, jsonb, uuid[], uuid), public.save_draft_version(uuid, jsonb, text, uuid[], uuid),
  public.upload_draft_version(uuid, jsonb, text, text, uuid, uuid), public.update_draft(uuid, uuid, jsonb, text, uuid),
  public.merge_draft(uuid, uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.save_draft(uuid, jsonb, uuid[], uuid), public.save_draft_version(uuid, jsonb, text, uuid[], uuid),
  public.upload_draft_version(uuid, jsonb, text, text, uuid, uuid), public.update_draft(uuid, uuid, jsonb, text, uuid),
  public.merge_draft(uuid, uuid, jsonb, text, uuid) to authenticated;
