-- Deleting a document or project now removes members' files too. Run once in
-- the Supabase SQL editor, after 20270105000000_lock_snapshot.sql.
--
-- Storage only removes a file the person can also see, and once its version is
-- gone, the project's owner couldn't see one a member uploaded: it stayed in
-- storage. Now they can, but only while removing files, and only files no
-- version uses. They still can't open, list or link to them.
create policy "files: owner finds unused ones to remove" on storage.objects for select to authenticated
  using (
    storage.allow_only_operation('storage.object.delete_many')
    and bucket_id = 'files'
    and public.is_owner(public.file_project(name))
    and not public.file_in_use(name)
  );
