-- Bookmarks: a saved spot inside a document, with a short label.
--
-- A bookmark records where it sits in the document's Markdown text as a character
-- offset plus the text that followed the anchor. The text lets the frontend find the
-- spot again after the document has been edited (the offset alone drifts when text
-- above it changes). The label is short by design: it is shown in a narrow rail next
-- to the page, and the interface caps it at 20 characters.

-- A document can only be bookmarked by its owner. This unique key lets the bookmarks
-- foreign key require that the document belongs to the bookmark owner, the same way
-- folders does it. Added in a guard so the migration can be replayed safely.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.documents'::regclass
      and conname = 'documents_id_owner_key'
  ) then
    alter table public.documents
      add constraint documents_id_owner_key unique (id, owner_id);
  end if;
end $$;

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  -- Character offset into the document text. Defaulted so a client that only knows
  -- the start of the document can still create a bookmark.
  anchor_offset integer not null default 0 check (anchor_offset >= 0),
  -- The text that followed the anchor when the bookmark was made, used to find the
  -- spot again after edits. Empty is allowed: the offset is then the only clue.
  anchor_text text not null default '',
  -- A little text before the anchor, to tell repeated phrases apart.
  anchor_prefix text not null default '',
  -- Shown in the bookmark rail. The interface caps it at 20 characters; this
  -- ceiling is only a backstop so a bad client cannot store an essay.
  label text not null default '' check (char_length(label) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Composite key: a bookmark can only point at a document owned by the same user,
  -- and it is removed with that document.
  constraint bookmarks_document_fkey foreign key (document_id, owner_id)
    references public.documents (id, owner_id)
    on delete cascade
);

create index if not exists bookmarks_document_offset_idx
  on public.bookmarks (document_id, anchor_offset);

-- Always enable Row-Level Security on every public table
alter table public.bookmarks enable row level security;

create policy "Users can view own bookmarks"
  on public.bookmarks for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Users can create own bookmarks"
  on public.bookmarks for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Users can update own bookmarks"
  on public.bookmarks for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Users can delete own bookmarks"
  on public.bookmarks for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Keep updated_at current when a label is edited. Reuses the generic trigger
-- function added with documents.updated_at.
create trigger bookmarks_updated_at
  before update on public.bookmarks
  for each row
  execute function public.update_document_timestamp();

-- Signed-out visitors have no reason to reach this table.
revoke all on table public.bookmarks from anon;
grant select, insert, update, delete on table public.bookmarks to authenticated, service_role;