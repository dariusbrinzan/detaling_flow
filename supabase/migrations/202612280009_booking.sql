create table public.rate_limit_windows (
  subject text not null,
  window_starts_at timestamptz not null,
  hits integer not null check (hits > 0),
  primary key (subject, window_starts_at)
);
create index rate_limit_cleanup on public.rate_limit_windows (window_starts_at);
alter table public.rate_limit_windows enable row level security;
revoke all on public.rate_limit_windows from anon, authenticated;

create function public.consume_rate_limit(subject text, maximum integer, window_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  bucket timestamptz;
  attempts integer;
begin
  if maximum not between 1 and 2000 or window_seconds not between 10 and 86400
    or char_length(subject) <> 64 then return false; end if;
  bucket := to_timestamp(floor(extract(epoch from statement_timestamp()) / window_seconds) * window_seconds);
  insert into public.rate_limit_windows as limits (subject, window_starts_at, hits) values (subject, bucket, 1)
  on conflict on constraint rate_limit_windows_pkey do update set hits = limits.hits + 1
    where limits.hits < maximum
  returning hits into attempts;
  return coalesce(attempts <= maximum, false);
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  service_id uuid not null,
  full_name text not null,
  email text not null,
  phone text not null,
  make text not null,
  model text not null,
  plate text,
  requested_at timestamptz not null,
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'declined')),
  appointment_id uuid,
  created_at timestamptz not null default now(),
  foreign key (studio_id, service_id) references public.services (studio_id, id),
  foreign key (studio_id, appointment_id) references public.appointments (studio_id, id) on delete cascade
);
create index booking_studio_recent on public.booking_requests (studio_id, created_at desc);
alter table public.booking_requests enable row level security;
revoke all on public.booking_requests from anon, authenticated;
grant select on public.booking_requests to authenticated;
create policy read_booking on public.booking_requests for select to authenticated
  using (public.studio_role(studio_id) in ('owner', 'manager', 'receptionist'));
create trigger audit_booking after insert or update or delete on public.booking_requests
  for each row execute function public.audit_change();

create function public.get_public_booking(studio_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', s.name, 'headline', s.booking_settings->>'headline', 'slug', s.slug,
    'description', s.booking_settings->>'description', 'timezone', s.timezone, 'currency', s.currency,
    'locale', s.locale, 'opening_hours', s.opening_hours, 'color', s.brand_color,
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price_minor', v.price_minor, 'duration_minutes', v.duration_minutes) order by v.name)
      from public.services v where v.studio_id = s.id and v.archived_at is null), '[]'::jsonb))
  from public.studios s where s.slug = studio_slug and s.booking_settings->'enabled' = 'true'::jsonb
$$;

create function public.request_booking(studio_slug text, payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target public.studios;
  request public.booking_requests;
  local_start timestamp;
  day_label text;
  day_hours jsonb;
  saved_id uuid;
begin
  select * into target from public.studios where slug = studio_slug and booking_settings->'enabled' = 'true'::jsonb;
  if not found then return null; end if;
  request := jsonb_populate_record(null::public.booking_requests, payload);
  if request.requested_at <= now() or request.requested_at > now() + interval '180 days' then
    raise exception 'Choose a future appointment within 180 days' using errcode = '22023';
  end if;
  local_start := request.requested_at at time zone target.timezone;
  day_label := (array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])[extract(isodow from local_start)::integer];
  day_hours := target.opening_hours->day_label;
  if target.opening_hours <> '{}'::jsonb and (day_hours is null
    or local_start::time < (day_hours->>'open')::time or local_start::time >= (day_hours->>'close')::time) then
    raise exception 'Requested start is outside opening hours' using errcode = '22023';
  end if;
  if not exists (select 1 from public.services where studio_id = target.id and id = request.service_id and archived_at is null) then
    raise exception 'Service not available' using errcode = '22023';
  end if;

  insert into public.booking_requests (studio_id, service_id, full_name, email, phone, make, model, plate, requested_at, notes)
  values (target.id, request.service_id, request.full_name, lower(request.email), request.phone, request.make,
    request.model, request.plate, request.requested_at, coalesce(request.notes, ''))
  returning id into saved_id;
  return saved_id;
end;
$$;

create function public.review_booking(target_studio uuid, target_request uuid, decision text, schedule_at timestamptz, assigned_employee uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  request public.booking_requests;
  offering public.services;
  matched_customer uuid;
  matched_vehicle uuid;
  new_appointment uuid;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  select * into request from public.booking_requests where studio_id = target_studio and id = target_request for update;
  if not found then return null; end if;
  if request.status = 'confirmed' and decision = 'confirm' then return request.appointment_id; end if;
  if request.status = 'declined' and decision = 'decline' then return request.id; end if;
  if request.status <> 'pending' then return null; end if;

  if decision = 'decline' then
    update public.booking_requests set status = 'declined' where id = request.id;
    return request.id;
  end if;
  if decision is distinct from 'confirm' or schedule_at is null or schedule_at <= now() then return null; end if;
  select * into offering from public.services where studio_id = target_studio and id = request.service_id and archived_at is null;
  if not found then return null; end if;

  perform 1 from public.studios where id = target_studio for update;
  select id into matched_customer from public.customers where studio_id = target_studio and archived_at is null
    and lower(email) = request.email and lower(full_name) = lower(request.full_name)
    order by created_at limit 1;
  if not found then
    insert into public.customers (studio_id, full_name, email, phone)
      values (target_studio, request.full_name, request.email, request.phone) returning id into matched_customer;
  end if;
  select id into matched_vehicle from public.vehicles where studio_id = target_studio and customer_id = matched_customer
    and lower(make) = lower(request.make) and lower(model) = lower(request.model)
    and (plate is null and request.plate is null or upper(plate) = upper(request.plate))
    order by created_at limit 1;
  if not found then
    insert into public.vehicles (studio_id, customer_id, make, model, plate)
      values (target_studio, matched_customer, request.make, request.model, request.plate) returning id into matched_vehicle;
  end if;
  new_appointment := public.save_appointment(target_studio, null, jsonb_build_object(
    'customer_id', matched_customer, 'vehicle_id', matched_vehicle, 'employee_id', assigned_employee, 'starts_at', schedule_at,
    'ends_at', schedule_at + make_interval(mins => offering.duration_minutes), 'status', 'confirmed',
    'price_minor', offering.price_minor, 'notes', request.notes
  ), array[request.service_id]);
  update public.booking_requests set status = 'confirmed', appointment_id = new_appointment where id = request.id;
  return new_appointment;
end;
$$;

revoke all on function public.get_public_booking(text), public.request_booking(text, jsonb),
  public.review_booking(uuid, uuid, text, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.get_public_booking(text) to anon, authenticated, service_role;
grant execute on function public.request_booking(text, jsonb) to service_role;
grant execute on function public.review_booking(uuid, uuid, text, timestamptz, uuid) to authenticated;
