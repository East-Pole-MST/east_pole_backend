create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  parent_id uuid,
  created_at timestamptz not null default now(),
  constraint folders_id_owner_key unique (id, owner_id),
  constraint folders_parent_fkey foreign key (parent_id, owner_id)
    references public.folders (id, owner_id)
    on delete set null (parent_id)
);

create index if not exists folders_owner_id_idx on public.folders (owner_id);
create index if not exists folders_parent_id_idx on public.folders (parent_id);

alter table public.folders enable row level security;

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

alter table public.documents
  add column if not exists folder_id uuid;

alter table public.documents
  add constraint documents_folder_fkey foreign key (folder_id, owner_id)
    references public.folders (id, owner_id)
    on delete set null (folder_id);

create index if not exists documents_folder_id_idx on public.documents (folder_id);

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
