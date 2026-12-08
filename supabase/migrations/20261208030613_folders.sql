-- Folders for organizing documents. A folder can sit inside another folder, and
-- a document can sit in one folder (or at the top level, with folder_id null).

-- 1. Folders -----------------------------------------------------------------

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  -- The folder this one sits inside, or null for a top-level folder
  parent_id uuid,
  created_at timestamptz not null default now(),
  -- Lets the foreign keys below require that a parent folder has the same owner
  constraint folders_id_owner_key unique (id, owner_id),
  constraint folders_parent_fkey foreign key (parent_id, owner_id)
    references public.folders (id, owner_id)
    on delete set null (parent_id)
);

create index if not exists folders_owner_id_idx on public.folders (owner_id);
create index if not exists folders_parent_id_idx on public.folders (parent_id);

-- Always enable Row-Level Security on every public table
alter table public.folders enable row level security;

-- Users can only see and change their own folders
create policy "Users can view own folders"
  on public.folders for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Users can create own folders"
  on public.folders for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Users can update own folders"
  on public.folders for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Users can delete own folders"
  on public.folders for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- A folder can't be moved inside itself or inside one of its own subfolders.
create or replace function public.prevent_folder_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;

  if exists (
    with recursive ancestors(id) as (
      select new.parent_id
      union
      select f.parent_id
        from public.folders f
        join ancestors a on f.id = a.id
        where f.parent_id is not null
    )
    select 1 from ancestors where id = new.id
  ) then
    raise exception 'A folder cannot be moved inside itself or one of its subfolders.'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists folders_prevent_cycle on public.folders;

create trigger folders_prevent_cycle
  before insert or update of parent_id on public.folders
  for each row execute function public.prevent_folder_cycle();

-- 2. Documents in folders ----------------------------------------------------

alter table public.documents
  add column if not exists folder_id uuid;

-- The folder must belong to the document's owner. If a folder is deleted
-- directly, its documents move to the top level rather than being deleted.
alter table public.documents
  add constraint documents_folder_fkey foreign key (folder_id, owner_id)
    references public.folders (id, owner_id)
    on delete set null (folder_id);

create index if not exists documents_folder_id_idx on public.documents (folder_id);

-- 3. Deleting a folder ---------------------------------------------------------
-- Deletes one folder and moves everything inside it (documents and subfolders)
-- up into the folder that contained it, all in one transaction. Documents are
-- never deleted. Runs with the caller's permissions, so Row-Level Security
-- limits it to the caller's own folders.
--
-- Called from the frontend as supabase.rpc('delete_folder', { target_folder_id }).

create or replace function public.delete_folder(target_folder_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_parent uuid;
begin
  select parent_id into new_parent
    from public.folders
    where id = target_folder_id;

  if not found then
    raise exception 'Folder % does not exist.', target_folder_id
      using errcode = 'no_data_found';
  end if;

  update public.documents
    set folder_id = new_parent
    where folder_id = target_folder_id;

  update public.folders
    set parent_id = new_parent
    where parent_id = target_folder_id;

  delete from public.folders
    where id = target_folder_id;
end;
$$;

revoke all on function public.delete_folder(uuid) from public, anon;
grant execute on function public.delete_folder(uuid) to authenticated;
