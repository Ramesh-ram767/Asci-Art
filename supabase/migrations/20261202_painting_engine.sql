-- =============================================================================
-- OUR LITTLE UNIVERSE — Painting Engine, Quotas, Subscriptions & PhonePe Schema
-- Non-destructive migration: preserves public.memories, public.artworks,
-- feedback tables, and existing file_storage RLS untouched.
-- =============================================================================

-- 1. Free Usage Quotas (attached strictly to auth.users.id, never email text)
create table if not exists public.painting_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references auth.users(id) on delete cascade,
  free_paintings_used integer not null default 0 check (free_paintings_used >= 0),
  free_stories_used integer not null default 0 check (free_stories_used >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists painting_usage_set_updated_at on public.painting_usage;
create trigger painting_usage_set_updated_at
  before update on public.painting_usage
  for each row
  execute function public.set_updated_at();

alter table public.painting_usage enable row level security;

-- Users can ONLY read their own quota; client INSERT/UPDATE/DELETE is denied.
drop policy if exists "Users can read their own painting usage" on public.painting_usage;
create policy "Users can read their own painting usage"
  on public.painting_usage
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 2. Payment Orders (PhonePe / Gateway orders)
create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gateway text not null default 'phonepe',
  gateway_order_id text unique not null,
  amount integer not null check (amount in (20, 100)),
  currency text not null default 'INR',
  status text not null default 'pending' check (
    status in ('pending', 'paid', 'failed', 'cancelled', 'expired', 'refunded')
  ),
  plan_type text not null check (plan_type in ('weekly', 'monthly')),
  gateway_payment_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_orders_user_idx
  on public.payment_orders (user_id, created_at desc);

drop trigger if exists payment_orders_set_updated_at on public.payment_orders;
create trigger payment_orders_set_updated_at
  before update on public.payment_orders
  for each row
  execute function public.set_updated_at();

alter table public.payment_orders enable row level security;

-- Users can ONLY read their own orders; only server-side Edge Functions write orders.
drop policy if exists "Users can read their own payment orders" on public.payment_orders;
create policy "Users can read their own payment orders"
  on public.payment_orders
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 3. Prepaid Subscriptions (7-day Weekly ₹20, 30-day Monthly ₹100)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_type text not null check (plan_type in ('weekly', 'monthly')),
  amount integer not null check (amount in (20, 100)),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  status text not null check (status in ('active', 'expired', 'cancelled')),
  payment_order_id uuid references public.payment_orders(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists subscriptions_user_expires_idx
  on public.subscriptions (user_id, expires_at desc);

alter table public.subscriptions enable row level security;

-- Users can ONLY read their own subscriptions; clients cannot activate or extend plans.
drop policy if exists "Users can read their own subscriptions" on public.subscriptions;
create policy "Users can read their own subscriptions"
  on public.subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 4. Painted Memories Gallery Table (AI-Reconstructed Paintings + Optional Stories)
create table if not exists public.painting_artworks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Painted Memory',
  original_prompt text not null,
  scene_summary jsonb,
  generated_image_path text not null,
  original_generated_path text not null,
  reference_image_paths text[] not null default '{}',
  version_history jsonb not null default '[]'::jsonb,
  story text,
  story_format text,
  style text not null default 'Cinematic Realism',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists painting_artworks_user_created_idx
  on public.painting_artworks (user_id, created_at desc);

drop trigger if exists painting_artworks_set_updated_at on public.painting_artworks;
create trigger painting_artworks_set_updated_at
  before update on public.painting_artworks
  for each row
  execute function public.set_updated_at();

alter table public.painting_artworks enable row level security;

drop policy if exists "Users can view their own painted memories" on public.painting_artworks;
create policy "Users can view their own painted memories"
  on public.painting_artworks
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own painted memories" on public.painting_artworks;
create policy "Users can insert their own painted memories"
  on public.painting_artworks
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own painted memories" on public.painting_artworks;
create policy "Users can update their own painted memories"
  on public.painting_artworks
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own painted memories" on public.painting_artworks;
create policy "Users can delete their own painted memories"
  on public.painting_artworks
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 5. RPC: Initialize & Read Authenticated User's Quota + Active Subscription
create or replace function public.get_or_init_painting_quota()
returns table (
  free_paintings_used integer,
  free_stories_used integer,
  free_paintings_limit integer,
  free_stories_limit integer,
  active_plan_type text,
  subscription_starts_at timestamptz,
  subscription_expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_usage public.painting_usage;
  v_sub public.subscriptions;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into public.painting_usage (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_usage
  from public.painting_usage
  where user_id = v_uid;

  select * into v_sub
  from public.subscriptions
  where user_id = v_uid
    and status = 'active'
    and expires_at > now()
  order by expires_at desc
  limit 1;

  return query select
    v_usage.free_paintings_used,
    v_usage.free_stories_used,
    2::integer,
    1::integer,
    v_sub.plan_type,
    v_sub.starts_at,
    v_sub.expires_at;
end;
$$;

revoke all on function public.get_or_init_painting_quota() from public, anon;
grant execute on function public.get_or_init_painting_quota() to authenticated;

-- 6. Server-only Atomic Credit Verification & Consumption (service_role only)
create or replace function public.check_painting_access_server(
  p_user_id uuid,
  p_kind text
)
returns table (
  allowed boolean,
  has_active_subscription boolean,
  remaining_free integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usage public.painting_usage;
  v_has_sub boolean := false;
  v_rem integer := 0;
begin
  insert into public.painting_usage (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  select * into v_usage
  from public.painting_usage
  where user_id = p_user_id
  for update;

  select exists(
    select 1 from public.subscriptions
    where user_id = p_user_id
      and status = 'active'
      and expires_at > now()
  ) into v_has_sub;

  if p_kind = 'painting' then
    v_rem := greatest(0, 2 - v_usage.free_paintings_used);
  elsif p_kind = 'story' then
    v_rem := greatest(0, 1 - v_usage.free_stories_used);
  else
    raise exception 'Invalid quota kind';
  end if;

  return query select (v_has_sub or v_rem > 0), v_has_sub, v_rem;
end;
$$;

revoke all on function public.check_painting_access_server(uuid, text) from public, anon, authenticated;
grant execute on function public.check_painting_access_server(uuid, text) to service_role;

create or replace function public.consume_painting_credit_server(
  p_user_id uuid,
  p_kind text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_has_sub boolean := false;
begin
  select exists(
    select 1 from public.subscriptions
    where user_id = p_user_id
      and status = 'active'
      and expires_at > now()
  ) into v_has_sub;

  -- Active subscribers do not burn their free quota; enforce atomic update otherwise
  if v_has_sub then
    return;
  end if;

  if p_kind = 'painting' then
    update public.painting_usage
    set free_paintings_used = free_paintings_used + 1
    where user_id = p_user_id
      and free_paintings_used < 2;
    if not found then
      raise exception 'FREE_PAINTING_QUOTA_EXHAUSTED';
    end if;
  elsif p_kind = 'story' then
    update public.painting_usage
    set free_stories_used = free_stories_used + 1
    where user_id = p_user_id
      and free_stories_used < 1;
    if not found then
      raise exception 'FREE_STORY_QUOTA_EXHAUSTED';
    end if;
  else
    raise exception 'Invalid quota kind';
  end if;
end;
$$;

revoke all on function public.consume_painting_credit_server(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_painting_credit_server(uuid, text) to service_role;

-- 7. Idempotent Server-Only Subscription Activation from Verified Payment Order
create or replace function public.activate_subscription_from_order(
  p_gateway_order_id text,
  p_gateway_payment_id text
)
returns public.subscriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.payment_orders;
  v_existing_sub public.subscriptions;
  v_latest_expiry timestamptz;
  v_starts_at timestamptz := now();
  v_duration interval;
  v_new_sub public.subscriptions;
begin
  select * into v_order
  from public.payment_orders
  where gateway_order_id = p_gateway_order_id
  for update;

  if not found then
    raise exception 'PAYMENT_ORDER_NOT_FOUND';
  end if;

  -- Idempotency: if already marked paid, return its subscription without extending twice
  if v_order.status = 'paid' then
    select * into v_existing_sub
    from public.subscriptions
    where payment_order_id = v_order.id
    limit 1;
    return v_existing_sub;
  end if;

  update public.payment_orders
  set status = 'paid',
      gateway_payment_id = coalesce(p_gateway_payment_id, gateway_payment_id)
  where id = v_order.id;

  select max(expires_at) into v_latest_expiry
  from public.subscriptions
  where user_id = v_order.user_id
    and status = 'active'
    and expires_at > now();

  if v_latest_expiry is not null and v_latest_expiry > v_starts_at then
    v_starts_at := v_latest_expiry;
  end if;

  v_duration := case
    when v_order.plan_type = 'weekly' then interval '7 days'
    else interval '30 days'
  end;

  insert into public.subscriptions (
    user_id,
    plan_type,
    amount,
    starts_at,
    expires_at,
    status,
    payment_order_id
  )
  values (
    v_order.user_id,
    v_order.plan_type,
    v_order.amount,
    now(),
    v_starts_at + v_duration,
    'active',
    v_order.id
  )
  returning * into v_new_sub;

  return v_new_sub;
end;
$$;

revoke all on function public.activate_subscription_from_order(text, text) from public, anon, authenticated;
grant execute on function public.activate_subscription_from_order(text, text) to service_role;
