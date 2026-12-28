create table public.customer_portal_links (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  customer_id uuid not null,
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  revoked_at timestamptz,
  foreign key (studio_id, customer_id) references public.customers (studio_id, id) on delete cascade
);
create unique index portal_current_link on public.customer_portal_links (studio_id, customer_id) where revoked_at is null;
alter table public.customer_portal_links enable row level security;
revoke all on public.customer_portal_links from anon, authenticated;
grant select on public.customer_portal_links to authenticated;
create policy read_portal_links on public.customer_portal_links for select to authenticated
  using (public.studio_role(studio_id) in ('owner', 'manager', 'receptionist'));
create trigger audit_portal after insert or update or delete on public.customer_portal_links
  for each row execute function public.audit_change();

create function public.manage_customer_portal(target_studio uuid, target_customer uuid, create_link boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Portal access denied' using errcode = '42501';
  end if;
  perform 1 from public.customers where studio_id = target_studio and id = target_customer and archived_at is null for update;
  if not found then return false; end if;
  update public.customer_portal_links set revoked_at = now()
    where studio_id = target_studio and customer_id = target_customer and revoked_at is null;
  if create_link then
    insert into public.customer_portal_links (studio_id, customer_id) values (target_studio, target_customer);
  end if;
  return true;
end;
$$;

create function public.get_customer_portal(link_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with access as (
    select link.studio_id, link.customer_id, c.full_name, s.name, s.slug, s.locale, s.timezone,
      s.booking_settings->'enabled' = 'true'::jsonb as booking
    from public.customer_portal_links link join public.customers c on (link.studio_id, link.customer_id) = (c.studio_id, c.id)
    join public.studios s on s.id = link.studio_id
    where link.token = link_token and link.revoked_at is null and link.expires_at > now() and c.archived_at is null
  ), appointments as (
    select a.starts_at, a.ends_at, a.status, concat_ws(' ', v.make, v.model) as vehicle,
      (select string_agg(s.name, ', ' order by s.name) from public.appointment_services item
        join public.services s on (item.studio_id, item.service_id) = (s.studio_id, s.id)
        where (item.studio_id, item.appointment_id) = (a.studio_id, a.id)) as services
    from public.appointments a join access x on (x.studio_id, x.customer_id) = (a.studio_id, a.customer_id)
    join public.vehicles v on (a.studio_id, a.vehicle_id) = (v.studio_id, v.id)
    where a.starts_at >= now() - interval '30 days' and a.status <> 'cancelled'
    order by a.starts_at limit 60
  ), quotes as (
    select q.number, q.public_token, q.status, q.expires_at, q.currency, public.quote_totals(q.studio_id, q.id)->'total' as total
    from public.quotes q join access x on (x.studio_id, x.customer_id) = (q.studio_id, q.customer_id)
    where q.status = 'sent' and q.expires_at > now() order by q.created_at desc limit 60
  ), work_orders as (
    select o.number, o.status, o.total_minor, o.paid_minor, o.completed_at, q.currency,
      concat_ws(' ', v.make, v.model) as vehicle,
      (select string_agg(i.description, ', ' order by i.position) from public.quote_items i where (i.studio_id, i.quote_id) = (q.studio_id, q.id)) as services
    from public.work_orders o join access x on (x.studio_id, x.customer_id) = (o.studio_id, o.customer_id)
    join public.quotes q on (o.studio_id, o.quote_id) = (q.studio_id, q.id)
    join public.vehicles v on (o.studio_id, o.vehicle_id) = (v.studio_id, v.id)
    where o.status <> 'cancelled' order by o.created_at desc limit 200
  ), warranties as (
    select w.id, w.number, w.type, w.expires_on, w.maintenance_on, w.maintenance_requirements, w.revoked_at,
      concat_ws(' ', v.make, v.model) as vehicle
    from public.warranties w join access x on (x.studio_id, x.customer_id) = (w.studio_id, w.customer_id)
    join public.vehicles v on (w.studio_id, w.vehicle_id) = (v.studio_id, v.id)
    order by w.installed_on desc limit 200
  ), photos as (
    select f.id, f.file_name, i.stage, i.created_at, concat_ws(' ', v.make, v.model) as vehicle
    from public.customer_files f join access x on (x.studio_id, x.customer_id) = (f.studio_id, f.customer_id)
    join public.inspections i on i.id = f.inspection_id and i.studio_id = f.studio_id
    join public.vehicles v on v.id = i.vehicle_id and v.studio_id = i.studio_id
    where f.mime_type like 'image/%' order by i.created_at desc limit 60
  ), vehicles as (
    select concat_ws(' ', v.make, v.model) as vehicle, v.maintenance_on
    from public.vehicles v join access x on (x.studio_id, x.customer_id) = (v.studio_id, v.customer_id)
    where v.maintenance_on is not null order by v.maintenance_on
  )
  select jsonb_build_object('customer', x.full_name, 'studio', x.name, 'slug', x.slug,
    'locale', x.locale, 'timezone', x.timezone, 'booking', x.booking,
    'appointments', coalesce((select jsonb_agg(appointments order by starts_at) from appointments), '[]'::jsonb),
    'quotes', coalesce((select jsonb_agg(quotes order by number desc) from quotes), '[]'::jsonb),
    'work_orders', coalesce((select jsonb_agg(work_orders order by number desc) from work_orders), '[]'::jsonb),
    'warranties', coalesce((select jsonb_agg(warranties order by expires_on) from warranties), '[]'::jsonb),
    'photos', coalesce((select jsonb_agg(photos order by created_at desc) from photos), '[]'::jsonb),
    'vehicles', coalesce((select jsonb_agg(vehicles order by maintenance_on) from vehicles), '[]'::jsonb))
  from access x
$$;

create function public.portal_photo(link_token uuid, photo_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select f.object_path from public.customer_portal_links link
  join public.customers c on (link.studio_id, link.customer_id) = (c.studio_id, c.id)
  join public.customer_files f on (link.studio_id, link.customer_id) = (f.studio_id, f.customer_id)
  where link.token = link_token and link.revoked_at is null and link.expires_at > now() and c.archived_at is null
    and f.id = photo_id and f.inspection_id is not null and f.mime_type like 'image/%'
$$;

create function public.portal_certificate(link_token uuid, warranty_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('warranty', to_jsonb(w), 'studio', jsonb_build_object(
    'name', s.name, 'brand_color', s.brand_color, 'email', s.email, 'phone', s.phone, 'address', s.address, 'logo_path', s.logo_path), 'timezone', s.timezone)
  from public.customer_portal_links link join public.customers c on (link.studio_id, link.customer_id) = (c.studio_id, c.id)
  join public.warranties w on (link.studio_id, link.customer_id) = (w.studio_id, w.customer_id)
  join public.studios s on s.id = link.studio_id
  where link.token = link_token and link.revoked_at is null and link.expires_at > now() and c.archived_at is null and w.id = warranty_id
$$;

revoke all on function public.manage_customer_portal(uuid, uuid, boolean), public.get_customer_portal(uuid),
  public.portal_photo(uuid, uuid), public.portal_certificate(uuid, uuid) from public, anon, authenticated;
grant execute on function public.manage_customer_portal(uuid, uuid, boolean) to authenticated;
grant execute on function public.get_customer_portal(uuid), public.portal_photo(uuid, uuid), public.portal_certificate(uuid, uuid) to service_role;
