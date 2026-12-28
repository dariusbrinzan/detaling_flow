alter table public.warranties add column coverage_months integer check (coverage_months between 1 and 360);
alter table public.warranties add column maintenance_months integer check (maintenance_months between 1 and 120);
alter table public.warranties add column recipient jsonb not null default '{}';
create index warranties_vehicle on public.warranties (studio_id, vehicle_id);

create function public.issue_warranty(target_studio uuid, details jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  warranty public.warranties;
  issued uuid;
  snapshot jsonb;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Warranty access denied' using errcode = '42501';
  end if;
  warranty := jsonb_populate_record(null::public.warranties, details);

  select jsonb_build_object('customer', c.full_name, 'email', c.email, 'phone', c.phone,
    'make', v.make, 'model', v.model, 'plate', v.plate, 'vin', v.vin)
    into snapshot
    from public.vehicles v join public.customers c on (v.studio_id, v.customer_id) = (c.studio_id, c.id)
    where v.studio_id = target_studio and v.id = warranty.vehicle_id
      and c.id = warranty.customer_id and c.archived_at is null;
  if snapshot is null or warranty.coverage_months is null
    or warranty.maintenance_months > warranty.coverage_months
    or char_length(btrim(warranty.product)) not between 1 and 160
    or char_length(btrim(warranty.manufacturer)) not between 1 and 160
    or char_length(btrim(warranty.batch)) not between 1 and 120
    or char_length(btrim(warranty.installer)) not between 1 and 160
    or char_length(btrim(warranty.panels)) not between 1 and 2000
    or char_length(warranty.terms) > 8000
    or char_length(warranty.maintenance_requirements) > 8000 then
    raise exception 'Invalid warranty details' using errcode = '22023';
  end if;

  insert into public.warranties (studio_id, customer_id, vehicle_id, type, manufacturer, product, batch, installed_on,
    expires_on, maintenance_on, panels, terms, maintenance_requirements, installer, coverage_months, maintenance_months, recipient)
  values (target_studio, warranty.customer_id, warranty.vehicle_id, warranty.type, warranty.manufacturer, warranty.product,
    warranty.batch, warranty.installed_on, (warranty.installed_on + make_interval(months => warranty.coverage_months))::date,
    (warranty.installed_on + make_interval(months => warranty.maintenance_months))::date,
    warranty.panels, warranty.terms, warranty.maintenance_requirements, warranty.installer,
    warranty.coverage_months, warranty.maintenance_months, snapshot)
  returning id into issued;
  return issued;
end;
$$;

create function public.revoke_warranty(target_studio uuid, target_warranty uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager') then
    raise exception 'Warranty access denied' using errcode = '42501';
  end if;
  update public.warranties set revoked_at = now()
    where studio_id = target_studio and id = target_warranty and revoked_at is null;
  return found;
end;
$$;

create function public.verify_warranty(link_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'number', w.number, 'studio', s.name, 'type', w.type, 'manufacturer', w.manufacturer, 'product', w.product,
    'vehicle', jsonb_build_object('make', w.recipient->>'make', 'model', w.recipient->>'model'),
    'installed_on', w.installed_on, 'expires_on', w.expires_on, 'maintenance_on', w.maintenance_on,
    'status', case when w.revoked_at is not null then 'revoked'
      when w.expires_on < (now() at time zone s.timezone)::date then 'expired'
      when w.installed_on > (now() at time zone s.timezone)::date then 'scheduled'
      else 'active' end
  )
  from public.warranties w join public.studios s on s.id = w.studio_id where w.public_token = link_token
$$;

revoke all on function public.issue_warranty(uuid, jsonb), public.revoke_warranty(uuid, uuid),
  public.verify_warranty(uuid) from public, anon;
grant execute on function public.issue_warranty(uuid, jsonb), public.revoke_warranty(uuid, uuid) to authenticated;
grant execute on function public.verify_warranty(uuid) to anon, authenticated;
