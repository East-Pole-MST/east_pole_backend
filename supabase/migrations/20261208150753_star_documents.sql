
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
