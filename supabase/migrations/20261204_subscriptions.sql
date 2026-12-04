-- =============================================================================
-- OUR LITTLE UNIVERSE — Phase 2: Configurable Subscriptions & PhonePe AutoPay
-- Non-destructive additive migration. Preserves all existing tables & RLS.
-- =============================================================================

-- 1. Configurable Subscription Plans
create table if not exists public.subscription_plans (
  id text primary key check (id in ('free', 'starter', 'pro', 'premium')),
  name text not null,
  price_inr integer not null check (price_inr >= 0),
  monthly_image_limit integer not null check (monthly_image_limit > 0),
  allow_reference_editing boolean not null default false,
  allow_all_styles boolean not null default false,
  priority_access boolean not null default false,
  features jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists subscription_plans_set_updated_at on public.subscription_plans;
create trigger subscription_plans_set_updated_at
  before update on public.subscription_plans
  for each row
  execute function public.set_updated_at();

alter table public.subscription_plans enable row level security;

drop policy if exists "Anyone can read active subscription plans" on public.subscription_plans;
create policy "Anyone can read active subscription plans"
  on public.subscription_plans
  for select
  to anon, authenticated
  using (is_active = true);

insert into public.subscription_plans (
  id,
  name,
  price_inr,
  monthly_image_limit,
  allow_reference_editing,
  allow_all_styles,
  priority_access,
  features,
  sort_order,
  is_active
)
values
  (
    'free',
    'FREE PLAN',
    0,
    3,
    false,
    false,
    false,
    '["3 image generations per month","Basic AI image generation","Standard image download"]'::jsonb,
    1,
    true
  ),
  (
    'starter',
    'STARTER PLAN',
    99,
    30,
    true,
    true,
    false,
    '["30 image generations per month","AI image generation","Reference image editing"]'::jsonb,
    2,
    true
  ),
  (
    'pro',
    'PRO PLAN',
    199,
    100,
    true,
    true,
    true,
    '["100 image generations per month","Advanced image generation","Reference image editing","Priority access where available"]'::jsonb,
    3,
    true
  ),
  (
    'premium',
    'PREMIUM PLAN',
    399,
    250,
    true,
    true,
    true,
    '["250 image generations per month","All available painting styles","Reference image editing","Higher usage allowance"]'::jsonb,
    4,
    true
  )
on conflict (id) do update
set
  name = excluded.name,
  price_inr = excluded.price_inr,
  monthly_image_limit = excluded.monthly_image_limit,
  allow_reference_editing = excluded.allow_reference_editing,
  allow_all_styles = excluded.allow_all_styles,
  priority_access = excluded.priority_access,
  features = excluded.features,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

-- 2. User Subscriptions (Strictly server-written; user SELECT only)
create table if not exists public.user_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  status text not null check (status in ('pending', 'active', 'cancelled', 'expired', 'failed')),
  merchant_subscription_id text unique,
  phonepe_subscription_id text unique,
  starts_at timestamptz,
  expires_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_subscriptions_user_idx
  on public.user_subscriptions (user_id, created_at desc);

drop trigger if exists user_subscriptions_set_updated_at on public.user_subscriptions;
create trigger user_subscriptions_set_updated_at
  before update on public.user_subscriptions
  for each row
  execute function public.set_updated_at();

alter table public.user_subscriptions enable row level security;

drop policy if exists "Users can read their own user_subscriptions" on public.user_subscriptions;
create policy "Users can read their own user_subscriptions"
  on public.user_subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 3. Payment Transactions (Idempotent, strictly server-written; user SELECT only)
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  merchant_order_id text unique not null,
  phonepe_order_id text,
  phonepe_transaction_id text unique,
  amount_inr integer not null check (amount_inr >= 0),
  currency text not null default 'INR',
  status text not null check (status in ('pending', 'completed', 'failed', 'cancelled', 'refunded')),
  is_mock boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_transactions_user_idx
  on public.payment_transactions (user_id, created_at desc);

drop trigger if exists payment_transactions_set_updated_at on public.payment_transactions;
create trigger payment_transactions_set_updated_at
  before update on public.payment_transactions
  for each row
  execute function public.set_updated_at();

alter table public.payment_transactions enable row level security;

drop policy if exists "Users can read their own payment_transactions" on public.payment_transactions;
create policy "Users can read their own payment_transactions"
  on public.payment_transactions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 4. Monthly Generation Usage (Attached to auth.users.id + YYYY-MM)
create table if not exists public.generation_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_ym text not null,
  images_generated integer not null default 0 check (images_generated >= 0),
  reference_edits_used integer not null default 0 check (reference_edits_used >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period_ym)
);

create index if not exists generation_usage_user_period_idx
  on public.generation_usage (user_id, period_ym);

drop trigger if exists generation_usage_set_updated_at on public.generation_usage;
create trigger generation_usage_set_updated_at
  before update on public.generation_usage
  for each row
  execute function public.set_updated_at();

alter table public.generation_usage enable row level security;

drop policy if exists "Users can read their own generation_usage" on public.generation_usage;
create policy "Users can read their own generation_usage"
  on public.generation_usage
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 5. Authenticated RPC: Read Current Subscription & Monthly Usage Summary
create or replace function public.get_my_subscription_summary()
returns table (
  plan_id text,
  plan_name text,
  price_inr integer,
  monthly_image_limit integer,
  images_generated integer,
  images_remaining integer,
  allow_reference_editing boolean,
  allow_all_styles boolean,
  subscription_status text,
  starts_at timestamptz,
  expires_at timestamptz,
  cancelled_at timestamptz,
  period_ym text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ym text := to_char(now() at time zone 'utc', 'YYYY-MM');
  v_sub public.user_subscriptions;
  v_plan public.subscription_plans;
  v_usage public.generation_usage;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into public.generation_usage (user_id, period_ym)
  values (v_uid, v_ym)
  on conflict (user_id, period_ym) do nothing;

  select * into v_usage
  from public.generation_usage
  where user_id = v_uid and period_ym = v_ym;

  select * into v_sub
  from public.user_subscriptions
  where user_id = v_uid
    and status in ('active', 'cancelled')
    and (expires_at is null or expires_at > now())
  order by expires_at desc nulls last, created_at desc
  limit 1;

  if found then
    select * into v_plan
    from public.subscription_plans
    where id = v_sub.plan_id;
  else
    select * into v_plan
    from public.subscription_plans
    where id = 'free';
  end if;

  return query select
    v_plan.id,
    v_plan.name,
    v_plan.price_inr,
    v_plan.monthly_image_limit,
    coalesce(v_usage.images_generated, 0),
    greatest(0, v_plan.monthly_image_limit - coalesce(v_usage.images_generated, 0)),
    v_plan.allow_reference_editing,
    v_plan.allow_all_styles,
    coalesce(v_sub.status, 'active'),
    v_sub.starts_at,
    v_sub.expires_at,
    v_sub.cancelled_at,
    v_ym;
end;
$$;

revoke all on function public.get_my_subscription_summary() from public, anon;
grant execute on function public.get_my_subscription_summary() to authenticated;

-- 6. Server-Only Quota Check & Usage Recording (service_role only)
create or replace function public.check_subscription_generation_server(
  p_user_id uuid,
  p_is_reference_edit boolean default false
)
returns table (
  allowed boolean,
  reason text,
  plan_id text,
  monthly_limit integer,
  images_used integer,
  images_remaining integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ym text := to_char(now() at time zone 'utc', 'YYYY-MM');
  v_sub public.user_subscriptions;
  v_plan public.subscription_plans;
  v_usage public.generation_usage;
  v_rem integer := 0;
begin
  insert into public.generation_usage (user_id, period_ym)
  values (p_user_id, v_ym)
  on conflict (user_id, period_ym) do nothing;

  select * into v_usage
  from public.generation_usage
  where user_id = p_user_id and period_ym = v_ym
  for update;

  select * into v_sub
  from public.user_subscriptions
  where user_id = p_user_id
    and status in ('active', 'cancelled')
    and (expires_at is null or expires_at > now())
  order by expires_at desc nulls last, created_at desc
  limit 1;

  if found then
    select * into v_plan from public.subscription_plans where id = v_sub.plan_id;
  else
    select * into v_plan from public.subscription_plans where id = 'free';
  end if;

  v_rem := greatest(0, v_plan.monthly_image_limit - coalesce(v_usage.images_generated, 0));

  if p_is_reference_edit and not v_plan.allow_reference_editing then
    return query select
      false,
      'REFERENCE_EDITING_REQUIRES_PAID_PLAN',
      v_plan.id,
      v_plan.monthly_image_limit,
      coalesce(v_usage.images_generated, 0),
      v_rem;
    return;
  end if;

  if v_rem <= 0 then
    return query select
      false,
      'MONTHLY_LIMIT_REACHED',
      v_plan.id,
      v_plan.monthly_image_limit,
      coalesce(v_usage.images_generated, 0),
      0;
    return;
  end if;

  return query select
    true,
    'OK',
    v_plan.id,
    v_plan.monthly_image_limit,
    coalesce(v_usage.images_generated, 0),
    v_rem;
end;
$$;

revoke all on function public.check_subscription_generation_server(uuid, boolean) from public, anon, authenticated;
grant execute on function public.check_subscription_generation_server(uuid, boolean) to service_role;

create or replace function public.record_subscription_generation_server(
  p_user_id uuid,
  p_is_reference_edit boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ym text := to_char(now() at time zone 'utc', 'YYYY-MM');
  v_check record;
begin
  select * into v_check
  from public.check_subscription_generation_server(p_user_id, p_is_reference_edit);

  if not v_check.allowed then
    raise exception '%', v_check.reason;
  end if;

  update public.generation_usage
  set
    images_generated = images_generated + 1,
    reference_edits_used = reference_edits_used + case when p_is_reference_edit then 1 else 0 end
  where user_id = p_user_id and period_ym = v_ym;
end;
$$;

revoke all on function public.record_subscription_generation_server(uuid, boolean) from public, anon, authenticated;
grant execute on function public.record_subscription_generation_server(uuid, boolean) to service_role;

-- 7. Server-Only Idempotent Subscription Activation (Refuses Mock Transactions)
create or replace function public.activate_subscription_transaction_server(
  p_merchant_order_id text,
  p_phonepe_tx_id text,
  p_phonepe_sub_id text default null
)
returns public.user_subscriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.payment_transactions;
  v_existing_sub public.user_subscriptions;
  v_latest_expiry timestamptz;
  v_start timestamptz := now();
  v_sub public.user_subscriptions;
begin
  select * into v_tx
  from public.payment_transactions
  where merchant_order_id = p_merchant_order_id
  for update;

  if not found then
    raise exception 'PAYMENT_TRANSACTION_NOT_FOUND';
  end if;

  if v_tx.is_mock then
    raise exception 'MOCK_TRANSACTIONS_CANNOT_ACTIVATE_SUBSCRIPTIONS';
  end if;

  -- Idempotency: do not extend twice for same merchant_order_id
  if v_tx.status = 'completed' then
    select * into v_existing_sub
    from public.user_subscriptions
    where user_id = v_tx.user_id
      and plan_id = v_tx.plan_id
      and status = 'active'
    order by created_at desc
    limit 1;
    return v_existing_sub;
  end if;

  update public.payment_transactions
  set
    status = 'completed',
    phonepe_transaction_id = coalesce(p_phonepe_tx_id, phonepe_transaction_id),
    verified_at = now()
  where id = v_tx.id;

  select max(expires_at) into v_latest_expiry
  from public.user_subscriptions
  where user_id = v_tx.user_id
    and status in ('active', 'cancelled')
    and expires_at > now();

  if v_latest_expiry is not null and v_latest_expiry > v_start then
    v_start := v_latest_expiry;
  end if;

  insert into public.user_subscriptions (
    user_id,
    plan_id,
    status,
    merchant_subscription_id,
    phonepe_subscription_id,
    starts_at,
    expires_at
  )
  values (
    v_tx.user_id,
    v_tx.plan_id,
    'active',
    p_merchant_order_id,
    p_phonepe_sub_id,
    now(),
    v_start + interval '30 days'
  )
  returning * into v_sub;

  return v_sub;
end;
$$;

revoke all on function public.activate_subscription_transaction_server(text, text, text) from public, anon, authenticated;
grant execute on function public.activate_subscription_transaction_server(text, text, text) to service_role;
