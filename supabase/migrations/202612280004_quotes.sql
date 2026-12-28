alter table public.quotes add column recipient jsonb not null default '{}';
alter table public.quote_items add column position integer not null default 0 check (position >= 0);
alter table public.quote_items add column service_id uuid;
alter table public.quote_items add constraint quote_item_service_fk
  foreign key (studio_id, service_id) references public.services (studio_id, id) on delete set null (service_id);

create table public.quote_versions (
  id bigint generated always as identity primary key,
  studio_id uuid not null references public.studios on delete cascade,
  quote_id uuid not null,
  actor_id uuid references auth.users on delete set null,
  event text not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  foreign key (studio_id, quote_id) references public.quotes (studio_id, id) on delete cascade
);
create index quote_versions_history on public.quote_versions (studio_id, quote_id, id desc);
alter table public.quote_versions enable row level security;
revoke all on public.quote_versions from anon, authenticated;
grant select on public.quote_versions to authenticated;
create policy read_quote_versions on public.quote_versions for select to authenticated
  using (public.studio_role(studio_id) is not null);

create function public.quote_totals(target_studio uuid, target_quote uuid) returns jsonb
language sql stable set search_path = '' as $$
  with lines as (
    select i.quantity::bigint * i.unit_price_minor as subtotal, i.tax_bps,
      round(i.quantity::numeric * i.unit_price_minor * q.discount_bps / 10000)::bigint as discount
    from public.quote_items i join public.quotes q on (q.studio_id, q.id) = (i.studio_id, i.quote_id)
    where i.studio_id = target_studio and i.quote_id = target_quote
  ), totals as (
    select coalesce(sum(subtotal), 0) as subtotal, coalesce(sum(discount), 0) as discount,
      coalesce(sum(round((subtotal - discount)::numeric * tax_bps / 10000)), 0) as tax
    from lines
  )
  select jsonb_build_object('subtotal', subtotal, 'discount', discount, 'tax', tax, 'total', subtotal - discount + tax) from totals
$$;

revoke all on function public.quote_totals(uuid, uuid) from public, anon;
grant execute on function public.quote_totals(uuid, uuid) to authenticated;

create function public.record_quote_version(target_studio uuid, target_quote uuid, change_name text) returns void
language sql security definer set search_path = '' as $$
  insert into public.quote_versions (studio_id, quote_id, actor_id, event, snapshot)
  select q.studio_id, q.id, auth.uid(), change_name,
    (to_jsonb(q) - 'public_token') || jsonb_build_object(
      'totals', public.quote_totals(q.studio_id, q.id),
      'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.position)
        from public.quote_items i where (i.studio_id, i.quote_id) = (q.studio_id, q.id)), '[]'::jsonb)
    )
  from public.quotes q where q.studio_id = target_studio and q.id = target_quote
$$;
revoke all on function public.record_quote_version(uuid, uuid, text) from public, anon, authenticated;

create function public.save_quote(target_studio uuid, target_quote uuid, changes jsonb, lines jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved_id uuid;
  requested public.quotes;
  snapshot jsonb;
  studio_currency text;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Quote access denied' using errcode = '42501';
  end if;
  if lines is null or jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) not between 1 and 30 then
    raise exception 'A quote requires between one and thirty items' using errcode = '22023';
  end if;

  requested := jsonb_populate_record(null::public.quotes, changes);
  select jsonb_build_object('customer', c.full_name, 'email', c.email, 'phone', c.phone,
    'make', v.make, 'model', v.model, 'plate', v.plate, 'vin', v.vin)
    into snapshot
    from public.vehicles v join public.customers c on (v.studio_id, v.customer_id) = (c.studio_id, c.id)
    where v.studio_id = target_studio and v.id = requested.vehicle_id and c.id = requested.customer_id
      and (c.archived_at is null or exists (
        select 1 from public.quotes q where q.studio_id = target_studio and q.id = target_quote and q.customer_id = c.id
      ));
  if snapshot is null then raise exception 'Unknown customer and vehicle' using errcode = '22023'; end if;

  if target_quote is null then
    select currency into studio_currency from public.studios where id = target_studio;
    insert into public.quotes (studio_id, customer_id, vehicle_id, currency, discount_bps, deposit_minor, terms, recipient)
    values (target_studio, requested.customer_id, requested.vehicle_id, studio_currency,
      requested.discount_bps, requested.deposit_minor, requested.terms, snapshot)
    returning id into saved_id;
  else
    update public.quotes set customer_id = requested.customer_id, vehicle_id = requested.vehicle_id,
      discount_bps = requested.discount_bps, deposit_minor = requested.deposit_minor, terms = requested.terms, recipient = snapshot
      where studio_id = target_studio and id = target_quote and status = 'draft' returning id into saved_id;
    if saved_id is null then raise exception 'Only a draft quotation can be edited' using errcode = '22023'; end if;
  end if;

  delete from public.quote_items as old_line where old_line.studio_id = target_studio and old_line.quote_id = saved_id;
  insert into public.quote_items (studio_id, quote_id, position, service_id, description, quantity, unit_price_minor, tax_bps)
  select target_studio, saved_id, position::integer, nullif(value->>'service_id', '')::uuid,
    btrim(value->>'description'), (value->>'quantity')::integer, (value->>'unit_price_minor')::integer, (value->>'tax_bps')::integer
    from jsonb_array_elements(lines) with ordinality as item(value, position);
  if exists (select 1 from public.quote_items i where i.quote_id = saved_id and char_length(i.description) not between 1 and 300)
    or char_length(requested.terms) > 8000
    or requested.deposit_minor > (public.quote_totals(target_studio, saved_id)->>'total')::bigint then
    raise exception 'Check line descriptions, terms and deposit' using errcode = '22023';
  end if;

  perform public.record_quote_version(target_studio, saved_id, case when target_quote is null then 'Created' else 'Edited' end);
  return saved_id;
end;
$$;

create function public.publish_quote(target_studio uuid, target_quote uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Quote access denied' using errcode = '42501';
  end if;
  update public.quotes set status = 'sent', expires_at = now() + interval '30 days'
    where studio_id = target_studio and id = target_quote and status = 'draft';
  if not found then return false; end if;
  perform public.record_quote_version(target_studio, target_quote, 'Published');
  return true;
end;
$$;

create function public.get_public_quote(link_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'number', q.number, 'status', q.status, 'recipient', q.recipient - 'email' - 'phone' - 'vin',
    'currency', q.currency, 'terms', q.terms, 'deposit_minor', q.deposit_minor,
    'expires_at', q.expires_at, 'accepted_at', q.accepted_at,
    'studio', jsonb_build_object('name', s.name, 'brand_color', s.brand_color, 'email', s.email, 'phone', s.phone, 'address', s.address),
    'totals', public.quote_totals(q.studio_id, q.id),
    'items', (select jsonb_agg(jsonb_build_object('description', i.description, 'quantity', i.quantity,
      'unit_price_minor', i.unit_price_minor, 'tax_bps', i.tax_bps) order by i.position)
      from public.quote_items i where (i.studio_id, i.quote_id) = (q.studio_id, q.id))
  )
  from public.quotes q join public.studios s on s.id = q.studio_id
  where q.public_token = link_token and q.status in ('sent', 'accepted', 'declined') and q.expires_at > now()
$$;

create function public.respond_to_quote(link_token uuid, approved boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  target public.quotes;
  result_status public.quote_status := case when approved then 'accepted' else 'declined' end;
begin
  if approved is null then return false; end if;
  select * into target from public.quotes where public_token = link_token and expires_at > now() for update;
  if not found then return false; end if;
  if target.status = result_status then return true; end if;
  if target.status <> 'sent' then return false; end if;

  update public.quotes set status = result_status, accepted_at = case when approved then now() else null end
    where id = target.id;
  perform public.record_quote_version(target.studio_id, target.id, case when approved then 'Accepted' else 'Declined' end);
  return true;
end;
$$;

create function public.convert_quote(target_studio uuid, target_quote uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target public.quotes;
  work_order uuid;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Work order access denied' using errcode = '42501';
  end if;
  select * into target from public.quotes where studio_id = target_studio and id = target_quote and status = 'accepted' for update;
  if not found then raise exception 'The quotation must be accepted first' using errcode = '22023'; end if;
  select id into work_order from public.work_orders where studio_id = target_studio and quote_id = target_quote;
  if found then return work_order; end if;

  insert into public.work_orders (studio_id, quote_id, customer_id, vehicle_id, total_minor)
    values (target_studio, target_quote, target.customer_id, target.vehicle_id,
      (public.quote_totals(target_studio, target_quote)->>'total')::bigint)
    returning id into work_order;
  perform public.record_quote_version(target_studio, target_quote, 'Converted to work order');
  return work_order;
end;
$$;

create function public.update_work_order(
  target_studio uuid, target_order uuid, next_status public.appointment_status, assigned_employee uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
declare staff public.staff_role := public.studio_role(target_studio);
begin
  if staff is null then raise exception 'Work order access denied' using errcode = '42501'; end if;
  update public.work_orders set status = next_status,
    employee_id = case when staff = 'detailer' then employee_id else assigned_employee end,
    completed_at = case when next_status = 'completed' then coalesce(completed_at, now()) else null end
    where studio_id = target_studio and id = target_order and (
      staff in ('owner', 'manager', 'receptionist') or (employee_id = auth.uid() and
        ((status = 'confirmed' and next_status = 'in_progress')
        or (status = 'in_progress' and next_status = 'quality_inspection')
        or (status = 'quality_inspection' and next_status = 'ready_for_pickup')
        or (status = 'ready_for_pickup' and next_status = 'completed')))
    );
  return found;
end;
$$;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  work_order_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  method text not null check (method in ('cash', 'card', 'bank_transfer', 'other')),
  paid_at timestamptz not null default now(),
  recorded_by uuid references auth.users on delete set null,
  foreign key (studio_id, work_order_id) references public.work_orders (studio_id, id) on delete cascade
);
create index payments_studio_date on public.payments (studio_id, paid_at desc);
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
create policy read_payments on public.payments for select to authenticated
  using (public.studio_role(studio_id) is not null);
create trigger audit_payment after insert or update or delete on public.payments for each row execute function public.audit_change();

create function public.record_payment(target_studio uuid, target_order uuid, payment_id uuid, amount bigint, payment_method text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target public.work_orders;
begin
  if coalesce(public.studio_role(target_studio)::text, '') not in ('owner', 'manager', 'receptionist') then
    raise exception 'Payment access denied' using errcode = '42501';
  end if;
  select * into target from public.work_orders where studio_id = target_studio and id = target_order for update;
  if not found then return false; end if;
  if exists (select 1 from public.payments where id = payment_id and studio_id = target_studio
    and work_order_id = target_order and amount_minor = amount and method = payment_method) then return true; end if;
  if target.status = 'cancelled' or amount is null or amount <= 0 or amount > target.total_minor - target.paid_minor then return false; end if;

  insert into public.payments (id, studio_id, work_order_id, amount_minor, method, recorded_by)
    values (payment_id, target_studio, target_order, amount, payment_method, auth.uid());
  update public.work_orders set paid_minor = paid_minor + amount where id = target_order;
  return true;
end;
$$;

revoke all on function public.save_quote(uuid, uuid, jsonb, jsonb), public.publish_quote(uuid, uuid),
  public.convert_quote(uuid, uuid), public.update_work_order(uuid, uuid, public.appointment_status, uuid),
  public.record_payment(uuid, uuid, uuid, bigint, text), public.get_public_quote(uuid), public.respond_to_quote(uuid, boolean)
  from public, anon;
grant execute on function public.save_quote(uuid, uuid, jsonb, jsonb), public.publish_quote(uuid, uuid),
  public.convert_quote(uuid, uuid), public.update_work_order(uuid, uuid, public.appointment_status, uuid),
  public.record_payment(uuid, uuid, uuid, bigint, text) to authenticated;
grant execute on function public.get_public_quote(uuid), public.respond_to_quote(uuid, boolean) to anon, authenticated;
