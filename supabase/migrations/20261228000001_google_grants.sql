-- Google Docs, part 2: lets signed-in people use their own row of
-- google_accounts. The row rule ("google accounts: yours") still limits each
-- person to their own row. Run once after 20261228000000_google_docs.sql.
revoke all on public.google_accounts from anon, authenticated;
grant select, insert, update, delete on public.google_accounts to authenticated;
