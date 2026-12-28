alter table public.customers add column deletion_requested_at timestamptz;
alter table public.customers add constraint deletion_profiles_stay_archived
  check (deletion_requested_at is null or archived_at is not null);

create function public.can_add_customer_file(target_studio uuid, target_customer uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.studio_role(target_studio) is null then return false; end if;
  perform 1 from public.customers where studio_id = target_studio and id = target_customer
    and deletion_requested_at is null for key share;
  return found;
end;
$$;
revoke all on function public.can_add_customer_file(uuid, uuid) from public, anon;
grant execute on function public.can_add_customer_file(uuid, uuid) to authenticated;

drop policy insert_customer_files on public.customer_files;
create policy insert_customer_files on public.customer_files for insert to authenticated
  with check (public.can_add_customer_file(studio_id, customer_id));
drop policy upload_private_customer_objects on storage.objects;
create policy upload_private_customer_objects on storage.objects for insert to authenticated
  with check (bucket_id = 'customer-files' and exists (
    select 1 from public.customer_files where object_path = storage.objects.name
      and public.can_add_customer_file(studio_id, customer_id)
  ));

create function public.export_customer(target_studio uuid, target_customer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare snapshot jsonb;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager') then
    raise exception 'Customer export access denied' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'customer', to_jsonb(c) - 'studio_id',
    'vehicles', coalesce((select jsonb_agg(to_jsonb(v) - 'studio_id') from public.vehicles v
      where (v.studio_id,v.customer_id) = (c.studio_id,c.id)), '[]'::jsonb),
    'appointments', coalesce((select jsonb_agg(to_jsonb(a) - 'studio_id' - 'employee_id' || jsonb_build_object('services',
      (select jsonb_agg(s.name order by s.name) from public.appointment_services svc join public.services s
        on (s.studio_id,s.id) = (svc.studio_id,svc.service_id) where (svc.studio_id,svc.appointment_id) = (a.studio_id,a.id))))
      from public.appointments a where (a.studio_id,a.customer_id) = (c.studio_id,c.id)), '[]'::jsonb),
    'quotations', coalesce((select jsonb_agg(to_jsonb(q) - 'studio_id' - 'public_token' || jsonb_build_object('items',
      (select jsonb_agg(to_jsonb(i) - 'studio_id' order by i.position) from public.quote_items i where (i.studio_id,i.quote_id) = (q.studio_id,q.id))))
      from public.quotes q where (q.studio_id,q.customer_id) = (c.studio_id,c.id)), '[]'::jsonb),
    'quote_history', coalesce((select jsonb_agg(to_jsonb(h) - 'studio_id' - 'actor_id') from public.quote_versions h join public.quotes q
      on (q.studio_id,q.id) = (h.studio_id,h.quote_id) where (q.studio_id,q.customer_id) = (c.studio_id,c.id)), '[]'::jsonb),
    'work_orders', coalesce((select jsonb_agg(to_jsonb(o) - 'studio_id' - 'employee_id' || jsonb_build_object('payments',
      (select jsonb_agg(to_jsonb(p) - 'studio_id' - 'recorded_by') from public.payments p where (p.studio_id,p.work_order_id) = (o.studio_id,o.id))))
      from public.work_orders o where (o.studio_id,o.customer_id) = (c.studio_id,c.id)), '[]'::jsonb),
    'warranties', coalesce((select jsonb_agg(to_jsonb(w) - 'studio_id' - 'public_token') from public.warranties w
      where (w.studio_id,w.customer_id) = (c.studio_id,c.id)), '[]'::jsonb),
    'inspections', coalesce((select jsonb_agg(to_jsonb(i) - 'studio_id' - 'recorded_by') from public.inspections i
      where (i.studio_id,i.customer_id) = (c.studio_id,c.id)), '[]'::jsonb),
    'booking_requests', coalesce((select jsonb_agg(to_jsonb(b) - 'studio_id') from public.booking_requests b where b.studio_id = c.studio_id
      and lower(b.email) = lower(c.email) and lower(b.full_name) = lower(c.full_name)), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('event', n.event, 'channel', n.channel, 'status', n.status,
      'delivered_at', n.delivered_at)) from public.notification_outbox n where (n.studio_id,n.customer_id) = (c.studio_id,c.id)), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(to_jsonb(f) - 'studio_id' - 'uploaded_by') from public.customer_files f
      where (f.studio_id,f.customer_id) = (c.studio_id,c.id)), '[]'::jsonb)
  ) into snapshot from public.customers c where c.studio_id = target_studio and c.id = target_customer;
  if snapshot is not null then
    insert into public.audit_events (studio_id, actor_id, record_id, entity, operation)
      values (target_studio, auth.uid(), target_customer, 'customers', 'EXPORT');
  end if;
  return snapshot;
end;
$$;

create function public.start_customer_deletion(target_studio uuid, target_customer uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare paths text[];
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager') then
    raise exception 'Customer deletion access denied' using errcode = '42501';
  end if;
  perform 1 from public.customers where studio_id = target_studio and id = target_customer for update;
  if not found then return null; end if;
  update public.customers set archived_at = coalesce(archived_at, now()), deletion_requested_at = now()
    where studio_id = target_studio and id = target_customer and deletion_requested_at is null;
  update public.customer_portal_links set revoked_at = now()
    where studio_id = target_studio and customer_id = target_customer and revoked_at is null;
  update public.quotes set expires_at = least(expires_at, now()) where studio_id = target_studio and customer_id = target_customer;
  update public.warranties set revoked_at = now() where studio_id = target_studio and customer_id = target_customer and revoked_at is null;
  select coalesce(array_agg(object_path), '{}'::text[]) into paths from public.customer_files
    where studio_id = target_studio and customer_id = target_customer;
  return paths;
end;
$$;

create function public.finish_customer_deletion(target_studio uuid, target_customer uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare target public.customers;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager') then
    raise exception 'Customer deletion access denied' using errcode = '42501';
  end if;
  select * into target from public.customers where studio_id = target_studio and id = target_customer
    and deletion_requested_at is not null for update;
  if not found then return false; end if;
  if exists (select 1 from storage.objects s join public.customer_files f on f.object_path = s.name
    where s.bucket_id = 'customer-files' and f.studio_id = target_studio and f.customer_id = target_customer) then return false; end if;
  delete from public.booking_requests where studio_id = target_studio and lower(email) = lower(target.email)
    and lower(full_name) = lower(target.full_name);
  delete from public.customers where studio_id = target_studio and id = target_customer;
  return found;
end;
$$;

revoke all on function public.export_customer(uuid, uuid), public.start_customer_deletion(uuid, uuid),
  public.finish_customer_deletion(uuid, uuid) from public, anon;
grant execute on function public.export_customer(uuid, uuid), public.start_customer_deletion(uuid, uuid),
  public.finish_customer_deletion(uuid, uuid) to authenticated;
