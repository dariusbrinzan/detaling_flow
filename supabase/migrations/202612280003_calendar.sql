create function public.save_appointment(target_studio uuid, target_appointment uuid, changes jsonb, service_ids uuid[])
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
      studio_id, customer_id, vehicle_id, employee_id, starts_at, ends_at, status, price_minor, notes
    ) values (
      target_studio, scheduled.customer_id, scheduled.vehicle_id, scheduled.employee_id, scheduled.starts_at,
      scheduled.ends_at, scheduled.status, scheduled.price_minor, scheduled.notes
    ) returning id into saved_id;
  else
    update public.appointments
      set customer_id = scheduled.customer_id, vehicle_id = scheduled.vehicle_id, employee_id = scheduled.employee_id,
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

create function public.move_appointment(target_studio uuid, target_appointment uuid, expected_start timestamptz, new_start timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  update public.appointments
    set starts_at = new_start, ends_at = new_start + (ends_at - starts_at)
    where studio_id = target_studio and id = target_appointment and starts_at = expected_start
      and status not in ('completed', 'cancelled');
  return found;
end;
$$;

create function public.change_assigned_appointment(target_studio uuid, target_appointment uuid, new_status public.appointment_status)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if public.studio_role(target_studio) is distinct from 'detailer' then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  update public.appointments set status = new_status
    where studio_id = target_studio and id = target_appointment and employee_id = auth.uid()
      and ((status = 'confirmed' and new_status = 'in_progress')
        or (status = 'in_progress' and new_status = 'quality_inspection')
        or (status = 'quality_inspection' and new_status = 'ready_for_pickup')
        or (status = 'ready_for_pickup' and new_status = 'completed'));
  return found;
end;
$$;

revoke all on function public.save_appointment(uuid, uuid, jsonb, uuid[]),
  public.move_appointment(uuid, uuid, timestamptz, timestamptz),
  public.change_assigned_appointment(uuid, uuid, public.appointment_status) from public, anon;
grant execute on function public.save_appointment(uuid, uuid, jsonb, uuid[]),
  public.move_appointment(uuid, uuid, timestamptz, timestamptz),
  public.change_assigned_appointment(uuid, uuid, public.appointment_status) to authenticated;
