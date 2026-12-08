-- Documents written in the East Pole editor, and the hook that gives every new
-- account a "Welcome to East Pole" onboarding document.

-- 1. Documents ---------------------------------------------------------------

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  -- Markdown, as the frontend editor (Tiptap) reads and writes it
  content text not null default '',
  -- The template this document was made from (for example 'onboarding'), or
  -- null for documents the user wrote. A user gets each template at most once;
  -- null never conflicts, so users can write as many documents as they like.
  template text,
  created_at timestamptz not null default now(),
  constraint documents_owner_template_key unique (owner_id, template)
);

-- Always enable Row-Level Security on every public table
alter table public.documents enable row level security;

-- Users can only see and change their own documents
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

-- 2. Onboarding hook ---------------------------------------------------------
-- When an account is created, ask the `onboarding` Edge Function to write the
-- user's welcome document. pg_net sends the request only after the sign-up
-- transaction commits, so a slow or failing function never blocks sign-up.
--
-- The function's address and key come from Vault, set once per environment
-- (see README, "Onboarding document"):
--   project_url           https://<project-ref>.supabase.co
--   functions_secret_key  the project's default secret API key (sb_secret_...)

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
    -- Never let onboarding stop someone from creating an account.
    raise warning 'onboarding: could not request a welcome document for user %: %', new.id, sqlerrm;
    return new;
end;
$$;

-- Only the trigger below runs this; nobody should call it through the API.
revoke all on function public.request_onboarding_document() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_request_onboarding on auth.users;

create trigger on_auth_user_created_request_onboarding
  after insert on auth.users
  for each row execute function public.request_onboarding_document();
