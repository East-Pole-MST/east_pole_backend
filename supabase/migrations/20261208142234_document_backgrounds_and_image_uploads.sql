-- Image uploads and document backgrounds.
--
-- Users upload images to the private "attachments" bucket, inside a folder named with
-- their user id. The upload and read policies for that folder already exist (see
-- 20261206073611_baseline_profiles_and_rls.sql). The app keeps background images
-- under <user id>/backgrounds/ and shows them through short-lived signed URLs.
--
-- A document's background is either one of the example photos that ship with the
-- frontend ("stock:<id>") or one of the user's own uploads ("upload:<object path>").

-- 1. The bucket. Create it where it doesn't exist yet (local and fresh environments),
--    keep it private, and only accept images up to 5 MB. SVG is left out on purpose,
--    because an SVG file can carry scripts.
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

-- 2. Users can delete their own files, and only their own. Uploading and reading are
--    already limited to the user's own folder.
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

-- 3. The background a document shows, or null for none. An upload must sit in the
--    document owner's own folder, so a document can never point at someone else's file
--    (they couldn't open it anyway: signed URLs need read access to the file).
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
