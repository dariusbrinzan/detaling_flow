create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  customer_id uuid not null,
  event text not null,
  channel text not null default 'email' check (channel in ('email', 'sms', 'whatsapp')),
  event_key text not null,
  destination text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed','suppressed')),
  attempts integer not null default 0,
  scheduled_at timestamptz not null default now(),
  lease_until timestamptz,
  claim_id uuid,
  provider_id text,
  last_error text,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  unique (studio_id, event_key, channel),
  foreign key (studio_id, customer_id) references public.customers (studio_id, id) on delete cascade
);
create index notifications_ready on public.notification_outbox (scheduled_at, status);
alter table public.notification_outbox enable row level security;
revoke all on public.notification_outbox from anon, authenticated;
grant select (id, studio_id, event, channel, status, attempts, scheduled_at, delivered_at, created_at)
  on public.notification_outbox to authenticated;
create policy manage_delivery_history on public.notification_outbox for select to authenticated
  using (public.studio_role(studio_id) in ('owner', 'manager'));

create function public.queue_notification(
  target_studio uuid, target_customer uuid, event_name text, dedupe text, details jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.notification_outbox (studio_id, customer_id, event, event_key, destination, payload)
  select c.studio_id, c.id, event_name, event_name || ':' || dedupe, c.email,
    details || jsonb_build_object('studio', s.name, 'customer', c.full_name, 'timezone', s.timezone,
      'locale', s.locale, 'reply_to', s.email, 'review_url', s.notification_preferences->>'review_url')
  from public.customers c join public.studios s on s.id = c.studio_id
  where c.studio_id = target_studio and c.id = target_customer and c.archived_at is null and c.email is not null
    and s.notification_preferences->event_name = 'true'::jsonb
  on conflict (studio_id, event_key, channel) do nothing
$$;
revoke all on function public.queue_notification(uuid, uuid, text, text, jsonb) from public, anon, authenticated;

create function public.queue_studio_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ref text := new.id::text;
begin
  if tg_table_name = 'appointments' then
    if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status is distinct from new.status or old.starts_at is distinct from new.starts_at) then
      perform public.queue_notification(new.studio_id, new.customer_id, 'appointment_confirmation',
        ref || ':' || extract(epoch from new.starts_at)::text, jsonb_build_object('starts_at', new.starts_at, 'appointment_id', new.id));
    elsif new.status = 'ready_for_pickup' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
      perform public.queue_notification(new.studio_id, new.customer_id, 'vehicle_ready', 'appointment:' || ref, jsonb_build_object('appointment_id', new.id));
    end if;
  elsif tg_table_name = 'quotes' then
    if new.status = 'sent' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
      perform public.queue_notification(new.studio_id, new.customer_id, 'quote_approval', ref,
        jsonb_build_object('quote_id', new.id, 'number', new.number, 'token', new.public_token));
    end if;
  elsif tg_table_name = 'work_orders' then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      if new.status = 'ready_for_pickup' then
        perform public.queue_notification(new.studio_id, new.customer_id, 'vehicle_ready', 'work-order:' || ref, jsonb_build_object('order_id', new.id, 'number', new.number));
      elsif new.status = 'completed' then
        perform public.queue_notification(new.studio_id, new.customer_id, 'review_request', ref, jsonb_build_object('order_id', new.id, 'number', new.number));
      end if;
    end if;
  elsif tg_table_name = 'warranties' then
    perform public.queue_notification(new.studio_id, new.customer_id, 'warranty_registered', ref,
      jsonb_build_object('warranty_id', new.id, 'number', new.number, 'token', new.public_token));
  end if;
  return new;
end;
$$;
revoke all on function public.queue_studio_event() from public, anon, authenticated;
create trigger appointment_notifications after insert or update of status, starts_at on public.appointments
  for each row execute function public.queue_studio_event();
create trigger quotation_notifications after insert or update of status on public.quotes
  for each row execute function public.queue_studio_event();
create trigger work_order_notifications after insert or update of status on public.work_orders
  for each row execute function public.queue_studio_event();
create trigger warranty_notifications after insert on public.warranties
  for each row execute function public.queue_studio_event();

create function public.schedule_studio_reminders() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.rate_limit_windows where window_starts_at < now() - interval '2 days';

  perform public.queue_notification(a.studio_id, a.customer_id, 'appointment_reminder',
    a.id::text || ':' || extract(epoch from a.starts_at)::text, jsonb_build_object('starts_at', a.starts_at, 'appointment_id', a.id))
  from public.appointments a join public.studios s on s.id = a.studio_id
  where a.status = 'confirmed' and a.starts_at > now() and a.starts_at <= now() + interval '24 hours'
    and s.notification_preferences->'appointment_reminder' = 'true'::jsonb;

  perform public.queue_notification(w.studio_id, w.customer_id, 'warranty_expiration', w.id::text || ':' || w.expires_on::text,
    jsonb_build_object('warranty_id', w.id, 'number', w.number, 'date', w.expires_on, 'token', w.public_token))
  from public.warranties w join public.studios s on s.id = w.studio_id
  where w.revoked_at is null and w.expires_on between (now() at time zone s.timezone)::date and (now() at time zone s.timezone)::date + 30
    and s.notification_preferences->'warranty_expiration' = 'true'::jsonb;

  perform public.queue_notification(w.studio_id, w.customer_id,
    case w.type when 'ceramic' then 'ceramic_maintenance' else 'ppf_inspection' end,
    w.id::text || ':' || w.maintenance_on::text,
    jsonb_build_object('warranty_id', w.id, 'product', w.product, 'date', w.maintenance_on, 'token', w.public_token))
  from public.warranties w join public.studios s on s.id = w.studio_id
  where w.revoked_at is null and w.type in ('ceramic', 'ppf') and w.expires_on >= (now() at time zone s.timezone)::date
    and w.maintenance_on between (now() at time zone s.timezone)::date and (now() at time zone s.timezone)::date + 14
    and s.notification_preferences->(case w.type when 'ceramic' then 'ceramic_maintenance' else 'ppf_inspection' end) = 'true'::jsonb;
end;
$$;

create function public.claim_notifications(claim uuid, batch integer) returns setof public.notification_outbox
language plpgsql security definer set search_path = '' as $$
begin
  update public.notification_outbox n set status = 'suppressed', last_error = 'Customer or notification settings changed'
  where n.status = 'pending' and exists (
    select 1 from public.customers c join public.studios s on s.id = c.studio_id where (c.studio_id, c.id) = (n.studio_id, n.customer_id)
      and (c.archived_at is not null or c.email is distinct from n.destination or s.notification_preferences->n.event is distinct from 'true'::jsonb)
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

create function public.complete_notification(target uuid, claim uuid, result text, provider text, failure text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if result not in ('sent','retry','failed','suppressed') then return false; end if;
  update public.notification_outbox
  set status = case when result = 'retry' then case when attempts >= 5 then 'failed' else 'pending' end else result end,
    provider_id = provider, last_error = left(failure, 180), lease_until = null, claim_id = null,
    scheduled_at = case when result = 'retry' then now() + make_interval(mins => 5 * attempts) else scheduled_at end,
    delivered_at = case when result = 'sent' then now() else null end
  where id = target and status = 'processing' and claim_id = claim;
  return found;
end;
$$;

revoke all on function public.schedule_studio_reminders(), public.claim_notifications(uuid, integer),
  public.complete_notification(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.schedule_studio_reminders(), public.claim_notifications(uuid, integer),
  public.complete_notification(uuid, uuid, text, text, text) to service_role;
