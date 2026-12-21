-- Google Docs: connect your Google Drive, open your draft in Google Docs, and
-- update your draft from it. Run once in the Supabase SQL editor, after
-- 20261227000000_merged_files.sql.

-- Your Google sign-in. The token is encrypted by the app with a key only the
-- server has, so a leaked row can't be used.
create table public.google_accounts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token text not null check (char_length(token) <= 2000),
  email text check (char_length(email) <= 320),
  updated_at timestamptz not null default now()
);
alter table public.google_accounts enable row level security;
create policy "google accounts: yours" on public.google_accounts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Granted in 20261228000001_google_grants.sql.

-- The Google Docs copy of a draft, and the version it was made from or last
-- brought back as. When the draft changes some other way (settling
-- conflicts), the copy is out of date and a new one is made.
alter table public.drafts
  add column google_file text check (char_length(google_file) <= 200),
  add column google_from uuid references public.versions (id) on delete set null;

create function public.set_draft_google(p_draft uuid, p_file text, p_from uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.drafts;
begin
  r := public.writable_draft(p_draft);
  if p_file is not null and (p_file !~ '^[A-Za-z0-9_-]{10,200}$') then
    raise exception 'That isn''t a Google Docs file' using errcode = '22023';
  end if;
  if p_from is not null and not exists (select 1 from public.versions where id = p_from and document_id = r.document_id) then
    raise exception 'There''s no such version' using errcode = '22023';
  end if;
  update public.drafts set google_file = p_file, google_from = p_from where id = p_draft;
end;
$$;

revoke execute on function public.set_draft_google(uuid, text, uuid) from public, anon;
grant execute on function public.set_draft_google(uuid, text, uuid) to authenticated;
