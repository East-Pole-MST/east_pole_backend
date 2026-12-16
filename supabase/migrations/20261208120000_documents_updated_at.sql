alter table public.documents
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.documents'::regclass
      and conname = 'documents_title_length_check'
  ) then
    alter table public.documents
      add constraint documents_title_length_check
      check (char_length(title) <= 1000) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.documents'::regclass
      and conname = 'documents_content_length_check'
  ) then
    alter table public.documents
      add constraint documents_content_length_check
      check (char_length(content) <= 1000000) not valid;
  end if;
end $$;

alter table public.documents validate constraint documents_title_length_check;
alter table public.documents validate constraint documents_content_length_check;

create index if not exists documents_owner_id_idx on public.documents (owner_id);

create or replace function public.update_document_timestamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists documents_updated_at on public.documents;

create trigger documents_updated_at
  before update on public.documents
  for each row
  when (
    new.title is distinct from old.title
    or new.content is distinct from old.content
  )
  execute function public.update_document_timestamp();

revoke all on table public.documents from anon;
