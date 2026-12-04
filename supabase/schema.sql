-- =============================================================================
-- OUR LITTLE UNIVERSE — Supabase Schema, Private Storage & Row Level Security
-- Run this in the Supabase Dashboard SQL Editor if not already applied.
-- =============================================================================

-- 1. Memories Metadata Table
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,
  caption text,
  created_at timestamptz not null default now()
);

create index if not exists memories_user_created_idx
  on public.memories (user_id, created_at desc);

-- Always enforce Row Level Security
alter table public.memories enable row level security;

-- Drop & recreate strict per-user policies on public.memories
drop policy if exists "Users can view their own memories" on public.memories;
create policy "Users can view their own memories"
  on public.memories
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own memories" on public.memories;
create policy "Users can insert their own memories"
  on public.memories
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own memories" on public.memories;
create policy "Users can update their own memories"
  on public.memories
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own memories" on public.memories;
create policy "Users can delete their own memories"
  on public.memories
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2. Private Storage Bucket ('file_storage')
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'file_storage',
  'file_storage',
  false,
  26214400, -- 25 MB limit
  array['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = array['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

-- Strict user-scoped Storage RLS policies (folder prefix must equal auth.uid())
drop policy if exists "Authenticated users can read own memory files" on storage.objects;
create policy "Authenticated users can read own memory files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'file_storage'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users can upload own memory files" on storage.objects;
create policy "Authenticated users can upload own memory files"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'file_storage'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users can update own memory files" on storage.objects;
create policy "Authenticated users can update own memory files"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'file_storage'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'file_storage'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users can delete own memory files" on storage.objects;
create policy "Authenticated users can delete own memory files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'file_storage'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
