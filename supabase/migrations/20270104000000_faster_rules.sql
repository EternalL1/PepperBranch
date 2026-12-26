-- Faster access rules and deletes. Run once in the Supabase SQL editor, after
-- 20270103000000_private_drafts.sql.
--
-- Nobody sees anything more or less than before. The old rules asked "is this
-- yours?" about each row, so listing your projects checked every project on
-- the site. These work out what's yours once, then go straight to it.

-- The projects you're in, and their documents. Read as the database owner,
-- like is_member, so the rules below can use them.
create function public.my_projects() returns setof uuid
language sql stable security definer set search_path = '' rows 20 as $$
  select m.project_id from public.project_members m where m.user_id = auth.uid();
$$;

create function public.my_documents() returns setof uuid
language sql stable security definer set search_path = '' rows 100 as $$
  select d.id from public.project_members m join public.documents d on d.project_id = m.project_id where m.user_id = auth.uid();
$$;

revoke execute on function public.my_projects(), public.my_documents() from public, anon;
grant execute on function public.my_projects(), public.my_documents() to authenticated;

-- `= any (array(select …))` runs the function once per query, and lets the
-- database use its indexes. `in (select …)` doesn't do the second.
alter policy "projects: members" on public.projects using (id = any (array(select public.my_projects())));
alter policy "members: members" on public.project_members using (project_id = any (array(select public.my_projects())));
alter policy "documents: members" on public.documents using (project_id = any (array(select public.my_projects())));

-- The same rule as can_see_draft (20270103000000_private_drafts.sql), which
-- versions and files still use: change both together.
alter policy "drafts: visible ones" on public.drafts using (
  author_id = (select auth.uid())
  or (status in ('submitted', 'merged') and document_id = any (array(select public.my_documents())))
);
alter policy "versions: main, or a draft you can see" on public.versions using (
  document_id = any (array(select public.my_documents())) and (draft_id is null or public.can_see_draft(draft_id))
);

-- Deleting a version checks that no draft still points at it. Without these,
-- that reads every draft on the site, once per deleted version.
create index on public.drafts (base_version_id);
create index on public.drafts (head_version_id);
create index on public.drafts (google_from);

-- Finds a project's files by the start of their names, instead of reading the
-- name of every file on the site. Otherwise as in 20270102000000_delete_project.sql.
create or replace function public.empty_project(p_project uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(p_project) then
    raise exception 'Only the project''s owner can delete it' using errcode = '42501';
  end if;
  -- Drafts first: they point at the versions they started from.
  delete from public.drafts r using public.documents d where d.id = r.document_id and d.project_id = p_project;
  delete from public.documents where project_id = p_project;
  return array(select o.name from storage.objects o where o.bucket_id = 'files' and o.name like p_project::text || '/%');
end;
$$;
