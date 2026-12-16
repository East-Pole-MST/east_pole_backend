create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null default '',
  template text,
  created_at timestamptz not null default now(),
  constraint documents_owner_template_key unique (owner_id, template)
);

alter table public.documents enable row level security;

create policy "Users can view own documents"
  on public.documents for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Users can create own documents"
  on public.documents for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Users can update own documents"
  on public.documents for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Users can delete own documents"
  on public.documents for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

create extension if not exists pg_net with schema extensions;

create or replace function public.request_onboarding_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret_key text;
begin
  select decrypted_secret into base_url
    from vault.decrypted_secrets
    where name = 'project_url';

  select decrypted_secret into secret_key
    from vault.decrypted_secrets
    where name = 'functions_secret_key';

  if base_url is null or secret_key is null then
    raise warning 'onboarding: Vault secrets project_url and functions_secret_key are not set, so no welcome document was requested for user %', new.id;
    return new;
  end if;

  perform net.http_post(
    url := rtrim(base_url, '/') || '/functions/v1/onboarding',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', secret_key
    ),
    body := jsonb_build_object('user_id', new.id),
    timeout_milliseconds := 10000
  );

  return new;
exception
  when others then
    raise warning 'onboarding: could not request a welcome document for user %: %', new.id, sqlerrm;
    return new;
end;
$$;

revoke all on function public.request_onboarding_document() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_request_onboarding on auth.users;

create trigger on_auth_user_created_request_onboarding
  after insert on auth.users
  for each row execute function public.request_onboarding_document();
