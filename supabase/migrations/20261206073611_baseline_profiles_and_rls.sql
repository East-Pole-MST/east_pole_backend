-- Provisional user profiles table linked to Supabase Auth
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

-- Always enable Row-Level Security on every public table
alter table public.profiles enable row level security;

do $$
begin
  -- Users can only read, insert, and update their own profile
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users can view own profile'
  ) then
    create policy "Users can view own profile"
      on public.profiles for select
      using (auth.uid() = id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users can update own profile'
  ) then
    create policy "Users can update own profile"
      on public.profiles for update
      using (auth.uid() = id)
      with check (auth.uid() = id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users can insert own profile'
  ) then
    create policy "Users can insert own profile"
      on public.profiles for insert
      with check (auth.uid() = id);
  end if;

  -- Storage RLS: users can only manage files inside a folder named with their user UUID
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Users can upload own images'
  ) then
    create policy "Users can upload own images"
      on storage.objects for insert
      to authenticated
      with check (
        bucket_id = 'attachments'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Users can view own images'
  ) then
    create policy "Users can view own images"
      on storage.objects for select
      to authenticated
      using (
        bucket_id = 'attachments'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;
end $$;