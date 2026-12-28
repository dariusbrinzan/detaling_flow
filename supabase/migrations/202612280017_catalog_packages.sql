alter table public.services add column is_package boolean not null default false;

create table public.service_package_items (
  studio_id uuid not null references public.studios on delete cascade,
  package_id uuid not null,
  service_id uuid not null,
  primary key (studio_id, package_id, service_id),
  foreign key (studio_id, package_id) references public.services (studio_id, id) on delete cascade,
  foreign key (studio_id, service_id) references public.services (studio_id, id) on delete cascade,
  check (package_id <> service_id)
);
alter table public.service_package_items enable row level security;
revoke all on public.service_package_items from anon, authenticated;
grant select on public.service_package_items to authenticated;
create policy read_catalog_packages on public.service_package_items for select to authenticated
  using (public.studio_role(studio_id) is not null);

revoke insert (studio_id, name, description, price_minor, materials_minor, duration_minutes, tax_bps),
  update (name, description, price_minor, materials_minor, duration_minutes, tax_bps) on public.services from authenticated;

create function public.save_catalog_entry(target_studio uuid, target_service uuid, details jsonb, components uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  entry public.services;
  saved_id uuid;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Service access denied' using errcode = '42501';
  end if;
  perform 1 from public.studios where id = target_studio for update;
  entry := jsonb_populate_record(null::public.services, details);
  if char_length(btrim(entry.name)) not between 1 and 120 or char_length(entry.description) > 8000 then
    raise exception 'Invalid service details' using errcode = '22023';
  end if;
  if entry.is_package and (coalesce(cardinality(components), 0) not between 2 and 20 or exists (
    select 1 from public.service_package_items where studio_id = target_studio and service_id = target_service
  ) or exists (
    select 1 from unnest(components) as part(id) where part.id = target_service or not exists (
      select 1 from public.services s where s.studio_id = target_studio and s.id = part.id and not s.is_package
        and (s.archived_at is null or exists (select 1 from public.service_package_items p
          where p.studio_id = target_studio and p.package_id = target_service and p.service_id = s.id))
    )
  )) then
    raise exception 'A package requires two or more individual services' using errcode = '22023';
  end if;

  if target_service is null then
    insert into public.services (studio_id, name, description, price_minor, materials_minor, duration_minutes, tax_bps, is_package)
    values (target_studio, entry.name, entry.description, entry.price_minor, entry.materials_minor, entry.duration_minutes, entry.tax_bps, entry.is_package)
    returning id into saved_id;
  else
    update public.services set name = entry.name, description = entry.description, price_minor = entry.price_minor,
      materials_minor = entry.materials_minor, duration_minutes = entry.duration_minutes, tax_bps = entry.tax_bps, is_package = entry.is_package
      where studio_id = target_studio and id = target_service returning id into saved_id;
    if not found then return null; end if;
  end if;
  delete from public.service_package_items where studio_id = target_studio and package_id = saved_id;
  if entry.is_package then
    insert into public.service_package_items (studio_id, package_id, service_id)
    select distinct target_studio, saved_id, part.id from unnest(components) as part(id);
  end if;
  return saved_id;
end;
$$;
revoke all on function public.save_catalog_entry(uuid, uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.save_catalog_entry(uuid, uuid, jsonb, uuid[]) to authenticated;

insert into public.service_package_items (studio_id, package_id, service_id)
select p.studio_id, p.id, s.id from public.studios a join public.services p on p.studio_id = a.id
join public.services s on s.studio_id = p.studio_id
where a.demo_workspace and (
  (p.name = 'Gloss and protect package' and s.name in ('Exterior detailing','One-stage polishing'))
  or (p.name = 'New car protection package' and s.name in ('Front-end PPF','Ceramic coating','Leather protection'))
) on conflict do nothing;
update public.services s set is_package = true where exists (
  select 1 from public.service_package_items i where (s.studio_id,s.id) = (i.studio_id,i.package_id)
);
