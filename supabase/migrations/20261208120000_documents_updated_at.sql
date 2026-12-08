-- Timestamp of the last edit, plus guardrails on how much a document can hold.
--
-- public.documents is defined in 20261207203825_documents_and_onboarding.sql. This
-- migration only adds to that table, so it replays after the table exists and can be
-- applied to a database that already holds documents.
--
-- The bounds below are deliberately loose. The frontend saves on every keystroke, so a
-- constraint tighter than what the editor can produce becomes a failed save.

alter table public.documents
  add column if not exists updated_at timestamptz not null default now();

-- A ceiling, not a minimum: the editor renders an empty title as "Untitled" while the
-- user is still typing, so an empty title has to stay allowed.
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

-- Validate separately so adding the checks does not hold a long lock on a table that is
-- being written to.
alter table public.documents validate constraint documents_title_length_check;
alter table public.documents validate constraint documents_content_length_check;

-- Row-Level Security filters by owner_id, so every request reads through this index.
create index if not exists documents_owner_id_idx on public.documents (owner_id);

-- Keep updated_at current on every edit. The when clause means moving a document into
-- another folder (see delete_folder in 20261208030613_folders.sql) is not an edit.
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

-- Signed-out visitors have no reason to reach this table.
revoke all on table public.documents from anon;