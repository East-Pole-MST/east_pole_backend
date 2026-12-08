-- Bookmarks: a writer can bookmark any of their documents. The sidebar shows
-- bookmarked documents as shortcuts in a "Bookmarks" group; the document itself
-- stays in its folder.
--
-- bookmarked_at is when the document was bookmarked (shortcuts are listed in
-- that order), or null when it isn't bookmarked. The existing Row-Level Security
-- policies and table grants on documents already cover this column, so users
-- can only bookmark their own documents.

alter table public.documents
  add column if not exists bookmarked_at timestamptz;
