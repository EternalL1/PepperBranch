-- Excel files: a document can be a spreadsheet (.xlsx) too. Run once in the
-- Supabase SQL editor, after 20270105000000_lock_snapshot.sql, and before
-- releasing the version of the app that takes them.
--
-- Everything else about them, who can see, add and merge them, works as it
-- does for Word files.
update storage.buckets
set allowed_mime_types = array[
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]
where id = 'files';
