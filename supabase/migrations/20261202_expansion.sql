-- =============================================================================
-- OUR LITTLE UNIVERSE — Expansion Schema Migration (Non-Destructive)
-- Preserves existing public.memories and file_storage policies untouched.
-- Adds: public.artworks, public.feedback, public.bug_reports,
--       public.site_ratings, public.suggestions, public.support_requests.
-- =============================================================================

-- 1. Artworks Table (Art Painting Studio)
create table if not exists public.artworks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  original_storage_path text,
  artwork_storage_path text not null,
  art_style text not null default 'Oil Painting',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists artworks_user_created_idx
  on public.artworks (user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists artworks_set_updated_at on public.artworks;
create trigger artworks_set_updated_at
  before update on public.artworks
  for each row
  execute function public.set_updated_at();

alter table public.artworks enable row level security;

drop policy if exists "Users can view their own artworks" on public.artworks;
create policy "Users can view their own artworks"
  on public.artworks
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own artworks" on public.artworks;
create policy "Users can insert their own artworks"
  on public.artworks
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own artworks" on public.artworks;
create policy "Users can update their own artworks"
  on public.artworks
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own artworks" on public.artworks;
create policy "Users can delete their own artworks"
  on public.artworks
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2. Combined Feedback Table
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text check (name is null or char_length(name) <= 80),
  email text check (email is null or char_length(email) <= 120),
  feedback_type text not null check (char_length(trim(feedback_type)) between 1 and 60),
  rating smallint check (rating is null or (rating between 1 and 5)),
  opinion text check (opinion is null or char_length(opinion) <= 2000),
  suggestion text check (suggestion is null or char_length(suggestion) <= 2000),
  comments text check (comments is null or char_length(comments) <= 2000),
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;

drop policy if exists "Authenticated or anon can submit feedback safely" on public.feedback;
create policy "Authenticated or anon can submit feedback safely"
  on public.feedback
  for insert
  to anon, authenticated
  with check (
    (auth.uid() is null and user_id is null)
    or (auth.uid() = user_id)
  );

drop policy if exists "Users can view only their own feedback" on public.feedback;
create policy "Users can view only their own feedback"
  on public.feedback
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 3. Site Ratings Table
create table if not exists public.site_ratings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);

alter table public.site_ratings enable row level security;

drop policy if exists "Anyone can submit bounded site rating" on public.site_ratings;
create policy "Anyone can submit bounded site rating"
  on public.site_ratings
  for insert
  to anon, authenticated
  with check (
    rating between 1 and 5
    and (
      (auth.uid() is null and user_id is null)
      or (auth.uid() = user_id)
    )
  );

drop policy if exists "Users can view only their own ratings" on public.site_ratings;
create policy "Users can view only their own ratings"
  on public.site_ratings
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Safe aggregate RPC: reveals summary ONLY when >= 3 real ratings exist
create or replace function public.get_site_rating_summary()
returns table (total_ratings bigint, average_rating numeric)
language sql
security definer
set search_path = public
as $$
  select
    count(*)::bigint as total_ratings,
    case
      when count(*) >= 3 then round(avg(rating)::numeric, 2)
      else null
    end as average_rating
  from public.site_ratings;
$$;

revoke all on function public.get_site_rating_summary() from public;
grant execute on function public.get_site_rating_summary() to anon, authenticated;

-- 4. Improvement Suggestions Table
create table if not exists public.suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  category text not null default 'General improvements' check (char_length(trim(category)) between 1 and 80),
  suggestion text not null check (char_length(trim(suggestion)) between 3 and 2000),
  created_at timestamptz not null default now()
);

alter table public.suggestions enable row level security;

drop policy if exists "Anyone can submit bounded suggestions" on public.suggestions;
create policy "Anyone can submit bounded suggestions"
  on public.suggestions
  for insert
  to anon, authenticated
  with check (
    (auth.uid() is null and user_id is null)
    or (auth.uid() = user_id)
  );

drop policy if exists "Users can view only their own suggestions" on public.suggestions;
create policy "Users can view only their own suggestions"
  on public.suggestions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 5. Bug Reports Table
create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  title text not null check (char_length(trim(title)) between 3 and 160),
  category text not null check (char_length(trim(category)) between 1 and 80),
  description text not null check (char_length(trim(description)) between 5 and 3000),
  steps_to_reproduce text check (steps_to_reproduce is null or char_length(steps_to_reproduce) <= 3000),
  expected_behavior text check (expected_behavior is null or char_length(expected_behavior) <= 1500),
  actual_behavior text check (actual_behavior is null or char_length(actual_behavior) <= 1500),
  device_info text check (device_info is null or char_length(device_info) <= 500),
  attachment_note text check (attachment_note is null or char_length(attachment_note) <= 500),
  created_at timestamptz not null default now()
);

alter table public.bug_reports enable row level security;

drop policy if exists "Anyone can submit bug reports" on public.bug_reports;
create policy "Anyone can submit bug reports"
  on public.bug_reports
  for insert
  to anon, authenticated
  with check (
    (auth.uid() is null and user_id is null)
    or (auth.uid() = user_id)
  );

drop policy if exists "Users can view only their own bug reports" on public.bug_reports;
create policy "Users can view only their own bug reports"
  on public.bug_reports
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 6. Support & Contact Requests Table
create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text check (name is null or char_length(name) <= 80),
  email text check (email is null or char_length(email) <= 120),
  category text not null check (char_length(trim(category)) between 1 and 80),
  message text not null check (char_length(trim(message)) between 5 and 3000),
  attachment_note text check (attachment_note is null or char_length(attachment_note) <= 500),
  created_at timestamptz not null default now()
);

alter table public.support_requests enable row level security;

drop policy if exists "Anyone can submit support requests" on public.support_requests;
create policy "Anyone can submit support requests"
  on public.support_requests
  for insert
  to anon, authenticated
  with check (
    (auth.uid() is null and user_id is null)
    or (auth.uid() = user_id)
  );

drop policy if exists "Users can view only their own support requests" on public.support_requests;
create policy "Users can view only their own support requests"
  on public.support_requests
  for select
  to authenticated
  using (auth.uid() = user_id);
