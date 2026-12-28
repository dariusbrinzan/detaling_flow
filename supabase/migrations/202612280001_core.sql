create extension if not exists btree_gist with schema extensions;

create type public.staff_role as enum ('owner', 'manager', 'detailer', 'receptionist');
create type public.appointment_status as enum (
  'pending', 'confirmed', 'in_progress', 'quality_inspection', 'ready_for_pickup', 'completed', 'cancelled'
);
create type public.quote_status as enum ('draft', 'sent', 'accepted', 'declined', 'expired');
create type public.warranty_type as enum ('ppf', 'ceramic', 'tint', 'wrap');

create table public.studios (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,62}$'),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'Europe/Bucharest',
  locale text not null default 'en' check (locale in ('en', 'ro', 'de')),
  vat_bps integer not null default 0 check (vat_bps between 0 and 10000),
  email text,
  phone text,
  address text,
  logo_path text,
  brand_color text not null default '#2563eb' check (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  opening_hours jsonb not null default '{}',
  quote_terms text not null default '',
  warranty_terms text not null default '',
  notification_preferences jsonb not null default '{}',
  booking_settings jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.memberships (
  studio_id uuid not null references public.studios on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role public.staff_role not null,
  display_name text not null,
  schedule jsonb not null default '{}',
  primary key (studio_id, user_id)
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  name text not null,
  address text,
  unique (studio_id, id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 160),
  email text,
  phone text,
  notes text not null default '',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (studio_id, id)
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  customer_id uuid not null,
  make text not null,
  model text not null,
  model_year integer check (model_year between 1886 and 2200),
  plate text,
  vin text,
  mileage integer check (mileage >= 0),
  color text,
  maintenance_on date,
  created_at timestamptz not null default now(),
  unique (studio_id, id),
  unique (studio_id, customer_id, id),
  foreign key (studio_id, customer_id) references public.customers (studio_id, id) on delete cascade
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  name text not null,
  description text not null default '',
  price_minor integer not null check (price_minor >= 0),
  materials_minor integer not null default 0 check (materials_minor >= 0),
  duration_minutes integer not null check (duration_minutes between 1 and 10080),
  tax_bps integer not null check (tax_bps between 0 and 10000),
  archived_at timestamptz,
  unique (studio_id, id)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  customer_id uuid not null,
  vehicle_id uuid not null,
  employee_id uuid,
  location_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'pending',
  price_minor integer not null default 0 check (price_minor >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (studio_id, id),
  foreign key (studio_id, customer_id, vehicle_id) references public.vehicles (studio_id, customer_id, id) on delete cascade,
  foreign key (studio_id, employee_id) references public.memberships (studio_id, user_id) on delete set null (employee_id),
  foreign key (studio_id, location_id) references public.locations (studio_id, id) on delete set null (location_id),
  exclude using gist (studio_id with =, employee_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
    where (employee_id is not null and status not in ('cancelled', 'completed')),
  exclude using gist (studio_id with =, vehicle_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
    where (status not in ('cancelled', 'completed'))
);

create table public.appointment_services (
  studio_id uuid not null references public.studios on delete cascade,
  appointment_id uuid not null,
  service_id uuid not null,
  primary key (studio_id, appointment_id, service_id),
  foreign key (studio_id, appointment_id) references public.appointments (studio_id, id) on delete cascade,
  foreign key (studio_id, service_id) references public.services (studio_id, id)
);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  number bigint generated always as identity,
  customer_id uuid not null,
  vehicle_id uuid not null,
  status public.quote_status not null default 'draft',
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  discount_bps integer not null default 0 check (discount_bps between 0 and 10000),
  deposit_minor integer not null default 0 check (deposit_minor >= 0),
  terms text not null default '',
  public_token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (studio_id, id),
  unique (studio_id, customer_id, vehicle_id, id),
  foreign key (studio_id, customer_id, vehicle_id) references public.vehicles (studio_id, customer_id, id) on delete cascade
);

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  quote_id uuid not null,
  description text not null,
  quantity integer not null check (quantity between 1 and 1000),
  unit_price_minor integer not null check (unit_price_minor >= 0),
  tax_bps integer not null check (tax_bps between 0 and 10000),
  foreign key (studio_id, quote_id) references public.quotes (studio_id, id) on delete cascade
);

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  number bigint generated always as identity,
  quote_id uuid not null unique,
  customer_id uuid not null,
  vehicle_id uuid not null,
  employee_id uuid,
  status public.appointment_status not null default 'confirmed',
  total_minor bigint not null check (total_minor >= 0),
  paid_minor bigint not null default 0 check (paid_minor between 0 and total_minor),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (studio_id, id),
  foreign key (studio_id, customer_id, vehicle_id, quote_id) references public.quotes (studio_id, customer_id, vehicle_id, id) on delete cascade,
  foreign key (studio_id, employee_id) references public.memberships (studio_id, user_id) on delete set null (employee_id)
);

create table public.warranties (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  number bigint generated always as identity,
  customer_id uuid not null,
  vehicle_id uuid not null,
  type public.warranty_type not null,
  manufacturer text not null,
  product text not null,
  batch text not null,
  installed_on date not null,
  expires_on date not null,
  maintenance_on date,
  panels text not null,
  terms text not null,
  maintenance_requirements text not null,
  installer text not null,
  public_token uuid not null unique default gen_random_uuid(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_on > installed_on),
  check (maintenance_on >= installed_on),
  foreign key (studio_id, customer_id, vehicle_id) references public.vehicles (studio_id, customer_id, id) on delete cascade
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  studio_id uuid not null references public.studios on delete cascade,
  actor_id uuid references auth.users on delete set null,
  entity text not null,
  record_id uuid not null,
  operation text not null,
  created_at timestamptz not null default now()
);

create index memberships_user on public.memberships (user_id);
create index customers_studio_name on public.customers (studio_id, full_name);
create index vehicles_studio_customer on public.vehicles (studio_id, customer_id);
create index appointments_studio_start on public.appointments (studio_id, starts_at);
create index quotes_studio_customer on public.quotes (studio_id, customer_id);
create index quote_items_quote on public.quote_items (studio_id, quote_id);
create index work_orders_studio_completed on public.work_orders (studio_id, completed_at);
create index warranties_studio_expiry on public.warranties (studio_id, expires_on);
create index audit_studio_recent on public.audit_events (studio_id, created_at desc);

create function public.studio_role(target uuid) returns public.staff_role
language sql stable security definer set search_path = ''
as $$
  select role from public.memberships where studio_id = target and user_id = auth.uid()
$$;

revoke all on function public.studio_role(uuid) from public;
grant execute on function public.studio_role(uuid) to authenticated;

create function public.create_studio(studio_name text, studio_slug text, staff_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare new_studio uuid;
begin
  if auth.uid() is null or char_length(btrim(staff_name)) not between 1 and 120 then
    raise exception 'Studio setup requires an authenticated user and staff name';
  end if;
  insert into public.studios (name, slug) values (btrim(studio_name), studio_slug)
    returning id into new_studio;
  insert into public.memberships (studio_id, user_id, role, display_name)
    values (new_studio, auth.uid(), 'owner', btrim(staff_name));
  return new_studio;
end;
$$;

revoke all on function public.create_studio(text, text, text) from public;
grant execute on function public.create_studio(text, text, text) to authenticated;

create function public.audit_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.audit_events (studio_id, actor_id, entity, record_id, operation)
      select old.studio_id, auth.uid(), tg_table_name, old.id, tg_op
      where exists (select 1 from public.studios where id = old.studio_id);
    return old;
  end if;
  insert into public.audit_events (studio_id, actor_id, entity, record_id, operation)
    values (new.studio_id, auth.uid(), tg_table_name, new.id, tg_op);
  return new;
end;
$$;

revoke all on function public.audit_change() from public;

alter table public.studios enable row level security;
alter table public.memberships enable row level security;
alter table public.audit_events enable row level security;

create policy read_studio on public.studios for select to authenticated using (public.studio_role(id) is not null);
create policy update_studio on public.studios for update to authenticated
  using (public.studio_role(id) in ('owner', 'manager'))
  with check (public.studio_role(id) in ('owner', 'manager'));
create policy read_team on public.memberships for select to authenticated
  using (public.studio_role(studio_id) is not null);
create policy read_audit on public.audit_events for select to authenticated
  using (public.studio_role(studio_id) in ('owner', 'manager'));

revoke all on public.studios, public.memberships, public.audit_events from anon, authenticated;
grant select on public.studios, public.memberships, public.audit_events to authenticated;
grant update (name, currency, timezone, locale, vat_bps, email, phone, address, logo_path, brand_color, opening_hours,
  quote_terms, warranty_terms, notification_preferences, booking_settings) on public.studios to authenticated;

do $$
declare resource text;
begin
  foreach resource in array array['locations', 'customers', 'vehicles', 'services', 'appointments',
    'appointment_services', 'quotes', 'quote_items', 'work_orders', 'warranties'] loop
    execute format('alter table public.%I enable row level security', resource);
    execute format('revoke all on public.%I from anon, authenticated', resource);
    execute format('grant select on public.%I to authenticated', resource);
    execute format('create policy read_studio_records on public.%I for select to authenticated using (public.studio_role(studio_id) is not null)', resource);
  end loop;

  foreach resource in array array['customers', 'vehicles', 'services', 'appointments', 'quotes', 'work_orders', 'warranties'] loop
    execute format('create trigger audit_records after insert or update or delete on public.%I for each row execute function public.audit_change()', resource);
  end loop;
end;
$$;
