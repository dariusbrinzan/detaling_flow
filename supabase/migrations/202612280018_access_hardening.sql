create function public.can_customize_studio(target_studio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.studio_role(target_studio) in ('owner', 'manager') and public.effective_plan(target_studio) = 'business', false)
$$;
revoke all on function public.can_customize_studio(uuid) from public, anon;
grant execute on function public.can_customize_studio(uuid) to authenticated;

drop policy create_studio_brand on storage.objects;
drop policy update_studio_brand on storage.objects;
create policy create_studio_brand on storage.objects for insert to authenticated with check (
  bucket_id = 'studio-branding' and exists (
    select 1 from public.studios s where storage.objects.name = s.id::text || '/logo' and public.can_customize_studio(s.id)
  )
);
create policy update_studio_brand on storage.objects for update to authenticated
  using (bucket_id = 'studio-branding' and exists (
    select 1 from public.studios s where storage.objects.name = s.id::text || '/logo' and public.can_customize_studio(s.id)
  ))
  with check (bucket_id = 'studio-branding' and exists (
    select 1 from public.studios s where storage.objects.name = s.id::text || '/logo' and public.can_customize_studio(s.id)
  ));

create or replace function public.claim_notifications(claim uuid, batch integer) returns setof public.notification_outbox
language plpgsql security definer set search_path = '' as $$
begin
  update public.notification_outbox n set status = 'suppressed', last_error = 'Customer or notification settings changed'
  where n.status = 'pending' and exists (
    select 1 from public.customers c join public.studios s on s.id = c.studio_id where (c.studio_id, c.id) = (n.studio_id, n.customer_id)
      and (c.archived_at is not null or c.email is distinct from n.destination or s.notification_preferences->n.event is distinct from 'true'::jsonb
        or coalesce(public.effective_plan(n.studio_id)::text, '') not in ('professional','business'))
  );
  update public.notification_outbox n set status = 'suppressed', last_error = 'Appointment changed'
  where n.status = 'pending' and n.event in ('appointment_confirmation','appointment_reminder')
    and not exists (select 1 from public.appointments a where a.id = (n.payload->>'appointment_id')::uuid and a.studio_id = n.studio_id
      and a.status = 'confirmed' and a.starts_at = (n.payload->>'starts_at')::timestamptz and a.starts_at > now());
  update public.notification_outbox n set status = 'suppressed', last_error = 'Quotation is no longer awaiting approval'
  where n.status = 'pending' and n.event = 'quote_approval'
    and not exists (select 1 from public.quotes q where q.id = (n.payload->>'quote_id')::uuid and q.studio_id = n.studio_id
      and q.status = 'sent' and q.expires_at > now());
  update public.notification_outbox n set status = 'failed', last_error = 'Retry limit reached'
    where n.status = 'processing' and n.lease_until < now() and n.attempts >= 5;

  return query with pending as (
    select n.id from public.notification_outbox n
      where ((n.status = 'pending' and n.scheduled_at <= now()) or (n.status = 'processing' and n.lease_until < now()))
        and n.attempts < 5
      order by n.scheduled_at, n.id limit greatest(1, least(batch, 30))
      for update skip locked
  )
  update public.notification_outbox n set status = 'processing', claim_id = claim,
    lease_until = now() + interval '5 minutes', attempts = n.attempts + 1
  from pending where n.id = pending.id returning n.*;
end;
$$;

create or replace function public.get_public_booking(studio_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', s.name, 'headline', s.booking_settings->>'headline', 'slug', s.slug,
    'description', s.booking_settings->>'description', 'timezone', s.timezone, 'currency', s.currency,
    'locale', s.locale, 'opening_hours', s.opening_hours, 'color', s.brand_color,
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price_minor', v.price_minor, 'duration_minutes', v.duration_minutes) order by v.name)
      from public.services v where v.studio_id = s.id and v.archived_at is null), '[]'::jsonb))
  from public.studios s where s.slug = studio_slug and s.booking_settings->'enabled' = 'true'::jsonb and public.effective_plan(s.id) is not null
$$;

create or replace function public.create_studio(studio_name text, studio_slug text, staff_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare new_studio uuid;
begin
  if auth.uid() is null or char_length(btrim(staff_name)) not between 1 and 120 then
    raise exception 'Studio setup requires an authenticated user and staff name';
  end if;
  if studio_slug in ('setup','auth','api','book','portal','approve','verify','join','demo','sign-in','favicon.ico','robots.txt') then
    raise exception 'That studio URL is reserved' using errcode = '22023';
  end if;
  insert into public.studios (name, slug) values (btrim(studio_name), studio_slug)
    returning id into new_studio;
  insert into public.memberships (studio_id, user_id, role, display_name)
    values (new_studio, auth.uid(), 'owner', btrim(staff_name));
  return new_studio;
end;
$$;
