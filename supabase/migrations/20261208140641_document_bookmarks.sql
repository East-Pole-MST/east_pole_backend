alter table public.documents
  add column if not exists bookmarked_at timestamptz;
