-- Whole documents are now "starred". "Bookmark" means a named spot inside a document
-- (the bookmarks table, 20261208180000_bookmarks.sql). This moves
-- documents.bookmarked_at (20261208140641_document_bookmarks.sql) to
-- documents.starred_at without breaking the frontend that is already published, which
-- still reads and writes bookmarked_at.
--
-- Step 1 of 2, this migration: add starred_at, copy the existing stars across, and
-- keep the two columns equal while either frontend may be in use. Whichever column a
-- request changes, the trigger copies it to the other.
--
-- Step 2, a later migration once the frontend that uses starred_at is live: drop the
-- trigger, its function and bookmarked_at.

alter table public.documents
  add column if not exists starred_at timestamptz;

update public.documents
set starred_at = bookmarked_at
where bookmarked_at is not null
  and starred_at is null;

create or replace function public.sync_document_star()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.starred_at := coalesce(new.starred_at, new.bookmarked_at);
    new.bookmarked_at := new.starred_at;
  elsif new.starred_at is distinct from old.starred_at then
    new.bookmarked_at := new.starred_at;
  elsif new.bookmarked_at is distinct from old.bookmarked_at then
    new.starred_at := new.bookmarked_at;
  end if;
  return new;
end;
$$;

drop trigger if exists documents_sync_star on public.documents;

create trigger documents_sync_star
  before insert or update on public.documents
  for each row
  execute function public.sync_document_star();
