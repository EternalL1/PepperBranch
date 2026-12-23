-- "No vDocs account uses this email" on Forgot your password. Run once in the
-- Supabase SQL editor, after 20261230000000_delete_draft.sql.
--
-- Says whether an account uses an email. Anyone can ask, signed out too, so
-- it answers at most 30 times in 10 minutes for the whole site: too few to
-- check a list of addresses. After that it returns null, and the app falls
-- back to "If this address has an account…".
create table public.account_checks (at timestamptz not null default now());
alter table public.account_checks enable row level security;
revoke all on public.account_checks from public, anon, authenticated;

create function public.has_account(p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.account_checks where at < now() - interval '10 minutes';
  if (select count(*) from public.account_checks) >= 30 then
    return null;
  end if;
  insert into public.account_checks default values;
  return exists (select 1 from auth.users where email = lower(trim(p_email)));
end;
$$;

revoke execute on function public.has_account(text) from public;
grant execute on function public.has_account(text) to anon, authenticated;
