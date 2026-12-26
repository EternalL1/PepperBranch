-- Closes a gap in who can save a draft. Run once in the Supabase SQL editor,
-- after 20270104000000_faster_rules.sql.
--
-- snapshot_draft saves a draft's unsaved text as a version. Submitting and
-- merging use it after checking whose draft it is, but anyone signed in could
-- also call it directly with a draft's id. Now only those two can.
revoke execute on function public.snapshot_draft(uuid, text) from public, anon, authenticated;
