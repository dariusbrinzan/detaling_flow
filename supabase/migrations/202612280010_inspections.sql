create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  customer_id uuid not null,
  vehicle_id uuid not null,
  stage text not null check (stage in ('check-in', 'check-out')),
  mileage integer not null check (mileage between 0 and 100000000),
  checklist jsonb not null,
  damage jsonb not null,
  comments text not null default '',
  signed_by text not null,
  signature jsonb not null,
  recorded_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (studio_id, customer_id, vehicle_id, id),
  foreign key (studio_id, customer_id, vehicle_id) references public.vehicles (studio_id, customer_id, id) on delete cascade
);
create index inspection_history on public.inspections (studio_id, vehicle_id, created_at desc);
alter table public.inspections enable row level security;
revoke all on public.inspections from anon, authenticated;
grant select on public.inspections to authenticated;
create policy read_inspection on public.inspections for select to authenticated
  using (public.studio_role(studio_id) is not null);
create trigger audit_inspections after insert or delete on public.inspections
  for each row execute function public.audit_change();

alter table public.customer_files add column inspection_id uuid;
alter table public.customer_files add constraint inspection_file_fk
  foreign key (studio_id, customer_id, vehicle_id, inspection_id)
  references public.inspections (studio_id, customer_id, vehicle_id, id) on delete cascade;
alter table public.customer_files add constraint inspection_files_are_photos
  check (inspection_id is null or (vehicle_id is not null and mime_type like 'image/%'));
grant insert (inspection_id) on public.customer_files to authenticated;

create function public.save_inspection(target_studio uuid, payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inspection public.inspections;
  saved_id uuid;
begin
  if public.studio_role(target_studio) is null then
    raise exception 'Inspection access denied' using errcode = '42501';
  end if;
  inspection := jsonb_populate_record(null::public.inspections, payload);
  if char_length(btrim(inspection.signed_by)) not between 1 and 160 or char_length(inspection.comments) > 8000
    or jsonb_typeof(inspection.damage) <> 'array' or jsonb_array_length(inspection.damage) > 30
    or jsonb_typeof(inspection.checklist) <> 'array' or jsonb_array_length(inspection.checklist) > 12
    or jsonb_typeof(inspection.signature) <> 'array' or jsonb_array_length(inspection.signature) not between 1 and 25
    or octet_length(inspection.signature::text) > 120000 then raise exception 'Invalid inspection' using errcode = '22023';
  end if;

  insert into public.inspections (studio_id, customer_id, vehicle_id, stage, mileage, checklist, damage,
    comments, signed_by, signature, recorded_by)
  values (target_studio, inspection.customer_id, inspection.vehicle_id, inspection.stage, inspection.mileage,
    inspection.checklist, inspection.damage, inspection.comments, inspection.signed_by, inspection.signature, auth.uid())
  returning id into saved_id;
  update public.vehicles set mileage = inspection.mileage
    where studio_id = target_studio and id = inspection.vehicle_id and (mileage is null or mileage < inspection.mileage);
  return saved_id;
end;
$$;
revoke all on function public.save_inspection(uuid, jsonb) from public, anon;
grant execute on function public.save_inspection(uuid, jsonb) to authenticated;
