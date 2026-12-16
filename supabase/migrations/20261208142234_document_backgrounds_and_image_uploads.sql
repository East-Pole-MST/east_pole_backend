insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments',
  'attachments',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Users can delete own images'
  ) then
    create policy "Users can delete own images"
      on storage.objects for delete
      to authenticated
      using (
        bucket_id = 'attachments'
        and (storage.foldername(name))[1] = (select auth.uid())::text
      );
  end if;
end $$;

alter table public.documents
  add column if not exists background_image text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.documents'::regclass
      and conname = 'documents_background_image_check'
  ) then
    alter table public.documents
      add constraint documents_background_image_check
      check (
        background_image is null
        or background_image ~ '^stock:[a-z0-9-]{1,64}$'
        or (
          starts_with(background_image, 'upload:' || owner_id::text || '/')
          and char_length(background_image) <= 1024
        )
      );
  end if;
end $$;
