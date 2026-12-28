do $$
declare resource text;
begin
  foreach resource in array array['customers', 'vehicles', 'services'] loop
    execute format('create policy create_records on public.%I for insert to authenticated with check (public.studio_role(studio_id) in (''owner'', ''manager'', ''receptionist''))', resource);
    execute format('create policy update_records on public.%I for update to authenticated using (public.studio_role(studio_id) in (''owner'', ''manager'', ''receptionist'')) with check (public.studio_role(studio_id) in (''owner'', ''manager'', ''receptionist''))', resource);
  end loop;
end;
$$;

grant insert (studio_id, full_name, email, phone, notes), update (full_name, email, phone, notes, archived_at)
on public.customers to authenticated;

grant insert (studio_id, customer_id, make, model, model_year, plate, vin, mileage, color, maintenance_on),
  update (make, model, model_year, plate, vin, mileage, color, maintenance_on)
on public.vehicles to authenticated;

grant insert (studio_id, name, description, price_minor, materials_minor, duration_minutes, tax_bps),
  update (name, description, price_minor, materials_minor, duration_minutes, tax_bps, archived_at)
on public.services to authenticated;

create unique index vehicles_unique_vin on public.vehicles (studio_id, upper(vin)) where vin is not null;
create unique index services_unique_name on public.services (studio_id, lower(name)) where archived_at is null;

create table public.customer_files (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  customer_id uuid not null,
  vehicle_id uuid,
  uploaded_by uuid default auth.uid() references auth.users on delete set null,
  object_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  created_at timestamptz not null default now(),
  foreign key (studio_id, customer_id) references public.customers (studio_id, id) on delete cascade,
  foreign key (studio_id, customer_id, vehicle_id) references public.vehicles (studio_id, customer_id, id) on delete cascade,
  check (object_path = studio_id::text || '/' || customer_id::text || '/' || id::text)
);
create index customer_files_customer on public.customer_files (studio_id, customer_id);
alter table public.customer_files enable row level security;
revoke all on public.customer_files from anon, authenticated;
grant select, delete, insert (id, studio_id, customer_id, vehicle_id, object_path, file_name, mime_type)
on public.customer_files to authenticated;
create policy read_customer_files on public.customer_files for select to authenticated
  using (public.studio_role(studio_id) is not null);
create policy insert_customer_files on public.customer_files for insert to authenticated
  with check (public.studio_role(studio_id) is not null);
create policy delete_customer_files on public.customer_files for delete to authenticated
  using (public.studio_role(studio_id) is not null and
    (uploaded_by = auth.uid() or public.studio_role(studio_id) in ('owner', 'manager', 'receptionist')));
create trigger audit_files after insert or delete on public.customer_files for each row execute function public.audit_change();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('customer-files', 'customer-files', false, 4194304, array['image/jpeg','image/png','image/webp','application/pdf']);

create policy read_private_customer_objects on storage.objects for select to authenticated
  using (bucket_id = 'customer-files' and exists (
    select 1 from public.customer_files where object_path = name
  ));
create policy upload_private_customer_objects on storage.objects for insert to authenticated
  with check (bucket_id = 'customer-files' and exists (
    select 1 from public.customer_files where object_path = name
  ));
create policy delete_private_customer_objects on storage.objects for delete to authenticated
  using (bucket_id = 'customer-files' and exists (
    select 1 from public.customer_files where object_path = name
      and (public.studio_role(studio_id) in ('owner', 'manager', 'receptionist') or owner_id = auth.uid()::text)
  ));
