grant insert (studio_id, name, address), update (name, address) on public.locations to authenticated;
create policy manage_location_inserts on public.locations for insert to authenticated
  with check (public.studio_role(studio_id) in ('owner', 'manager'));
create policy manage_location_updates on public.locations for update to authenticated
  using (public.studio_role(studio_id) in ('owner', 'manager'))
  with check (public.studio_role(studio_id) in ('owner', 'manager'));

create trigger audit_locations after insert or update or delete on public.locations
  for each row execute function public.audit_change();

alter table public.work_orders add column location_id uuid;
alter table public.work_orders add constraint work_order_location_fk
  foreign key (studio_id, location_id) references public.locations (studio_id, id) on delete set null (location_id);

create function public.assign_work_location(target_studio uuid, target_order uuid, next_location uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Work order access denied' using errcode = '42501';
  end if;
  update public.work_orders set location_id = next_location where studio_id = target_studio and id = target_order;
  return found;
end;
$$;
revoke all on function public.assign_work_location(uuid, uuid, uuid) from public, anon;
grant execute on function public.assign_work_location(uuid, uuid, uuid) to authenticated;

create function public.advanced_analytics(target_studio uuid, date_from timestamptz, date_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare report jsonb;
begin
  if public.studio_role(target_studio) is null or public.effective_plan(target_studio) is distinct from 'business' then
    raise exception 'Business plan access required' using errcode = '42501';
  end if;
  if date_from is null or date_to is null or date_to <= date_from or date_to - date_from > interval '368 days' then
    raise exception 'Invalid analytics dates' using errcode = '22023';
  end if;
  with orders as (
    select o.employee_id, o.location_id, o.id, q.currency, o.total_minor, o.paid_minor, o.status
    from public.work_orders o join public.quotes q on (o.studio_id,o.quote_id) = (q.studio_id,q.id)
    where o.studio_id = target_studio and o.created_at >= date_from and o.created_at < date_to and o.status <> 'cancelled'
  ), location_breakdown as (
    select coalesce(l.name, 'Unassigned') as location, currency, count(*) as jobs,
      count(*) filter (where o.status = 'completed') as completed,
      sum(o.total_minor) as quoted, sum(o.paid_minor) as paid, sum(o.total_minor - o.paid_minor) as outstanding
    from orders o left join public.locations l on l.studio_id = target_studio and l.id = o.location_id
    group by l.name, currency order by l.name nulls last, currency
  ), employee_breakdown as (
    select coalesce(m.display_name, 'Unassigned') as employee, count(*) as jobs,
      count(*) filter (where o.status = 'completed') as completed
    from orders o left join public.memberships m on m.studio_id = target_studio and m.user_id = o.employee_id
    group by m.display_name order by jobs desc, m.display_name
  ), quoting as (
    select count(*) as total, count(*) filter (where status = 'accepted') as accepted,
      count(*) filter (where status in ('sent','accepted','declined','expired')) as published,
      count(*) filter (where status = 'draft') as drafts
    from public.quotes where studio_id = target_studio and created_at >= date_from and created_at < date_to
  ), scheduling as (
    select coalesce(l.name, 'Unassigned') as location, count(*) as booked,
      count(*) filter (where a.status = 'cancelled') as cancelled,
      extract(epoch from coalesce(sum(a.ends_at - a.starts_at) filter (where a.status <> 'cancelled'), interval '0')) / 3600 as booked_hours
    from public.appointments a left join public.locations l on (a.studio_id, a.location_id) = (l.studio_id, l.id)
    where a.studio_id = target_studio and a.starts_at >= date_from and a.starts_at < date_to
    group by l.name order by l.name nulls last
  )
  select jsonb_build_object('locations', coalesce((select jsonb_agg(location_breakdown) from location_breakdown), '[]'::jsonb),
    'employees', coalesce((select jsonb_agg(employee_breakdown) from employee_breakdown), '[]'::jsonb),
    'quotes', (select to_jsonb(quoting) from quoting),
    'schedule', coalesce((select jsonb_agg(scheduling) from scheduling), '[]'::jsonb))
  into report;
  return report;
end;
$$;
revoke all on function public.advanced_analytics(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.advanced_analytics(uuid, timestamptz, timestamptz) to authenticated;

create or replace function public.save_appointment(target_studio uuid, target_appointment uuid, changes jsonb, service_ids uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved_id uuid;
  scheduled public.appointments;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  scheduled := jsonb_populate_record(null::public.appointments, changes);
  if scheduled.ends_at - scheduled.starts_at > interval '7 days' then
    raise exception 'Appointment duration exceeds seven days' using errcode = '22023';
  end if;

  if coalesce(cardinality(service_ids), 0) not between 1 and 30 or exists (
    select 1 from unnest(service_ids) as requested(id)
    where not exists (
      select 1 from public.services as service where service.studio_id = target_studio and service.id = requested.id
        and (service.archived_at is null or exists (
          select 1 from public.appointment_services as prior
          where prior.studio_id = target_studio and prior.appointment_id = target_appointment and prior.service_id = service.id
        ))
    )
  ) then
    raise exception 'Select available services' using errcode = '22023';
  end if;

  if target_appointment is null then
    if not exists (
      select 1 from public.customers where studio_id = target_studio and id = scheduled.customer_id and archived_at is null
    ) then
      raise exception 'Select an active customer' using errcode = '22023';
    end if;
    insert into public.appointments (
      studio_id, customer_id, vehicle_id, employee_id, location_id, starts_at, ends_at, status, price_minor, notes
    ) values (
      target_studio, scheduled.customer_id, scheduled.vehicle_id, scheduled.employee_id, scheduled.location_id, scheduled.starts_at,
      scheduled.ends_at, scheduled.status, scheduled.price_minor, scheduled.notes
    ) returning id into saved_id;
  else
    update public.appointments
      set customer_id = scheduled.customer_id, vehicle_id = scheduled.vehicle_id, employee_id = scheduled.employee_id, location_id = scheduled.location_id,
          starts_at = scheduled.starts_at, ends_at = scheduled.ends_at, status = scheduled.status,
          price_minor = scheduled.price_minor, notes = scheduled.notes
      where studio_id = target_studio and id = target_appointment
      returning id into saved_id;
    if saved_id is null then
      raise exception 'Appointment not found' using errcode = 'P0002';
    end if;
  end if;

  delete from public.appointment_services as existing
    where existing.studio_id = target_studio and existing.appointment_id = saved_id;
  insert into public.appointment_services (studio_id, appointment_id, service_id)
    select distinct target_studio, saved_id, id from unnest(service_ids) as requested(id);
  return saved_id;
end;
$$;
