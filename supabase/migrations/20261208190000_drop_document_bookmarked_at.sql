-- Step 2 of 2 of moving document stars to documents.starred_at (step 1:
-- 20261208150753_star_documents.sql).
--
-- Apply this only once the published frontend reads and writes starred_at, that is
-- after the frontend's "starred documents and in-document bookmarks" change is
-- deployed to GitHub Pages. Until then the published site still reads and writes
-- bookmarked_at, and starring a document there would fail.
--
-- Stars are already copied across and kept equal by the step 1 trigger, so nothing
-- is lost: this drops the trigger, its function and the old column.

drop trigger if exists documents_sync_star on public.documents;

drop function if exists public.sync_document_star();

alter table public.documents
  drop column if exists bookmarked_at;
