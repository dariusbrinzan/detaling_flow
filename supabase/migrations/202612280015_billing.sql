create type public.plan_tier as enum ('starter', 'professional', 'business');

alter table public.studios add column demo_workspace boolean not null default false;

create table public.studio_subscriptions (
  studio_id uuid primary key references public.studios on delete cascade,
  plan public.plan_tier not null default 'business',
  status text not null default 'trialing' check (status in (
    'trialing','active','past_due','canceled','unpaid','incomplete','incomplete_expired','paused'
  )),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  access_ends_at timestamptz,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  checkout_plan public.plan_tier,
  checkout_nonce uuid,
  checkout_started_at timestamptz,
  last_stripe_event bigint not null default 0,
  updated_at timestamptz not null default now()
);
create table public.stripe_events (
  event_id text primary key,
  processed_at timestamptz not null default now()
);
alter table public.studio_subscriptions enable row level security;
alter table public.stripe_events enable row level security;
revoke all on public.studio_subscriptions, public.stripe_events from anon, authenticated;
grant select on public.studio_subscriptions to authenticated;
create policy manage_subscription on public.studio_subscriptions for select to authenticated
  using (public.studio_role(studio_id) in ('owner', 'manager'));
insert into public.studio_subscriptions (studio_id, trial_ends_at)
  select id, created_at + interval '14 days' from public.studios;

create function public.start_studio_trial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.studio_subscriptions (studio_id, trial_ends_at) values (new.id, now() + interval '14 days');
  return new;
end;
$$;
create trigger start_studio_trial after insert on public.studios for each row execute function public.start_studio_trial();
revoke all on function public.start_studio_trial() from public, anon, authenticated;

create function public.effective_plan(target_studio uuid) returns public.plan_tier
language sql stable security definer set search_path = '' as $$
  select case when s.demo_workspace then 'business'::public.plan_tier
    when b.stripe_subscription_id is null and b.trial_ends_at > now() then 'business'::public.plan_tier
    when b.status in ('active','trialing') and b.access_ends_at > now() then b.plan
    else null end
  from public.studio_subscriptions b join public.studios s on s.id = b.studio_id where b.studio_id = target_studio
$$;
revoke all on function public.effective_plan(uuid) from public, anon, authenticated;

create function public.studio_entitlements(target_studio uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with access as (
    select public.effective_plan(target_studio) as plan where public.studio_role(target_studio) is not null
  )
  select jsonb_build_object('plan', plan, 'core', plan is not null,
    'professional', coalesce(plan in ('professional','business'), false),
    'business', coalesce(plan = 'business', false),
    'employee_limit', case plan when 'starter' then 1 when 'professional' then 5 when 'business' then null else 0 end)
  from access
$$;
revoke all on function public.studio_entitlements(uuid) from public, anon;
grant execute on function public.studio_entitlements(uuid) to authenticated;

create function public.enforce_plan_feature() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  access public.plan_tier;
  required public.plan_tier := tg_argv[0]::public.plan_tier;
begin
  access := public.effective_plan(new.studio_id);
  if access is null or (required = 'professional' and access = 'starter') or (required = 'business' and access <> 'business') then
    raise exception 'An active studio plan with this feature is required' using errcode = 'P0003';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_plan_feature() from public, anon, authenticated;

do $$
declare resource text;
begin
  foreach resource in array array['customers','vehicles','services','appointments','quotes','work_orders','payments','booking_requests'] loop
    execute format('create trigger enforce_paid_feature before insert on public.%I for each row execute function public.enforce_plan_feature(''starter'')', resource);
  end loop;
  foreach resource in array array['warranties','inspections','customer_portal_links'] loop
    execute format('create trigger enforce_paid_feature before insert on public.%I for each row execute function public.enforce_plan_feature(''professional'')', resource);
  end loop;
end;
$$;

create function public.enforce_staff_capacity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare access public.plan_tier;
declare staff_count integer;
begin
  perform 1 from public.studios where id = new.studio_id for update;
  if exists (select 1 from public.memberships where studio_id = new.studio_id and user_id = new.user_id) then return new; end if;
  access := public.effective_plan(new.studio_id);
  select count(*) into staff_count from public.memberships where studio_id = new.studio_id;
  if access is null or (access = 'starter' and staff_count >= 1) or (access = 'professional' and staff_count >= 5) then
    raise exception 'The employee limit for this plan has been reached' using errcode = 'P0003';
  end if;
  return new;
end;
$$;
create trigger subscription_staff_capacity before insert on public.memberships
  for each row execute function public.enforce_staff_capacity();
revoke all on function public.enforce_staff_capacity() from public, anon, authenticated;

create function public.enforce_location_capacity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare access public.plan_tier;
begin
  perform 1 from public.studios where id = new.studio_id for update;
  access := public.effective_plan(new.studio_id);
  if access is null or (access <> 'business' and exists (select 1 from public.locations where studio_id = new.studio_id)) then
    raise exception 'Multiple locations require the Business plan' using errcode = 'P0003';
  end if;
  return new;
end;
$$;
create trigger subscription_location_capacity before insert on public.locations
  for each row execute function public.enforce_location_capacity();
revoke all on function public.enforce_location_capacity() from public, anon, authenticated;

create function public.enforce_branding_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.brand_color is distinct from old.brand_color or new.logo_path is distinct from old.logo_path)
    and public.effective_plan(new.id) is distinct from 'business' then
    raise exception 'Custom branding requires the Business plan' using errcode = 'P0003';
  end if;
  return new;
end;
$$;
create trigger subscription_branding before update of brand_color, logo_path on public.studios
  for each row execute function public.enforce_branding_plan();
revoke all on function public.enforce_branding_plan() from public, anon, authenticated;

create function public.enforce_notification_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.effective_plan(new.studio_id)::text, '') not in ('professional','business') then return null; end if;
  return new;
end;
$$;
create trigger subscription_outbox before insert on public.notification_outbox
  for each row execute function public.enforce_notification_plan();
revoke all on function public.enforce_notification_plan() from public, anon, authenticated;

create function public.reserve_checkout(target_studio uuid, target_plan public.plan_tier, customer_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare record public.studio_subscriptions;
begin
  select * into record from public.studio_subscriptions where studio_id = target_studio for update;
  if not found or (record.stripe_customer_id is not null and record.stripe_customer_id <> customer_ref)
    or (record.stripe_subscription_id is not null and record.status in ('active','trialing','past_due','unpaid','paused','incomplete')) then
    return null;
  end if;
  if record.checkout_nonce is not null and record.checkout_started_at > now() - interval '24 hours' then
    if record.checkout_plan = target_plan then
      return jsonb_build_object('nonce', record.checkout_nonce, 'started_at', record.checkout_started_at, 'trial_ends_at', record.trial_ends_at);
    end if;
    return null;
  end if;
  update public.studio_subscriptions set stripe_customer_id = customer_ref, checkout_nonce = gen_random_uuid(),
    checkout_plan = target_plan, checkout_started_at = date_trunc('second', now()), updated_at = now() where studio_id = target_studio
    returning * into record;
  return jsonb_build_object('nonce', record.checkout_nonce, 'started_at', record.checkout_started_at, 'trial_ends_at', record.trial_ends_at);
end;
$$;

create function public.clear_checkout(target_studio uuid, checkout uuid) returns void
language sql security definer set search_path = '' as $$
  update public.studio_subscriptions set checkout_nonce = null, checkout_plan = null, checkout_started_at = null, updated_at = now()
    where studio_id = target_studio and checkout_nonce = checkout
$$;

create function public.apply_stripe_subscription(
  stripe_event text, event_time bigint, target_studio uuid, customer_ref text, subscription_ref text,
  new_plan public.plan_tier, new_status text, access_until timestamptz
) returns boolean language plpgsql security definer set search_path = '' as $$
declare record public.studio_subscriptions;
begin
  select * into record from public.studio_subscriptions where studio_id = target_studio and stripe_customer_id = customer_ref for update;
  if not found then return false; end if;
  insert into public.stripe_events (event_id) values (stripe_event) on conflict do nothing;
  if not found then return true; end if;
  if record.last_stripe_event > event_time or (record.stripe_subscription_id is not null
    and record.stripe_subscription_id <> subscription_ref and record.status in ('active','trialing','past_due')) then return true;
  end if;
  update public.studio_subscriptions set stripe_subscription_id = subscription_ref, plan = new_plan, status = new_status,
    access_ends_at = access_until, checkout_nonce = null, checkout_plan = null, checkout_started_at = null,
    last_stripe_event = event_time, updated_at = now()
    where studio_id = target_studio;
  return true;
end;
$$;

revoke all on function public.reserve_checkout(uuid, public.plan_tier, text), public.clear_checkout(uuid, uuid),
  public.apply_stripe_subscription(text, bigint, uuid, text, text, public.plan_tier, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.reserve_checkout(uuid, public.plan_tier, text), public.clear_checkout(uuid, uuid),
  public.apply_stripe_subscription(text, bigint, uuid, text, text, public.plan_tier, text, timestamptz)
  to service_role;
