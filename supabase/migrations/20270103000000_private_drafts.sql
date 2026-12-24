-- A sent-back draft is private again. Run once in the Supabase SQL editor,
-- after 20270102000000_delete_project.sql.

-- A draft is private while its author can write in it. That includes one the
-- owner sent back: the author is rewriting it, and the owner sees it again
-- once it's resubmitted. Others see it while it waits for review, and once
-- it's merged. Its versions and Word files follow the same rule.
create or replace function public.can_see_draft(d uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.drafts r
    where r.id = d and (r.author_id = auth.uid()
      or (r.status in ('submitted', 'merged') and public.is_member(public.document_project(r.document_id))))
  );
$$;
