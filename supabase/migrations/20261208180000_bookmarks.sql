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
  anchor_offset integer not null default 0 check (anchor_offset >= 0),
  anchor_text text not null default '',
  anchor_prefix text not null default '',
  label text not null default '' check (char_length(label) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookmarks_document_fkey foreign key (document_id, owner_id)
    references public.documents (id, owner_id)
    on delete cascade
);

create index if not exists bookmarks_document_offset_idx
  on public.bookmarks (document_id, anchor_offset);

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

create trigger bookmarks_updated_at
  before update on public.bookmarks
  for each row
  execute function public.update_document_timestamp();

-- Signed-out visitors have no reason to reach this table.
revoke all on table public.bookmarks from anon;
grant select, insert, update, delete on table public.bookmarks to authenticated, service_role;
