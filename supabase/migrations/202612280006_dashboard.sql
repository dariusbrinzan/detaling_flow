create function public.studio_dashboard(target_studio uuid, first_day date, last_day date, report_currency text)
returns jsonb language sql stable set search_path = '' as $$
  with period as (
    select s.timezone, (now() at time zone s.timezone)::date as today,
      first_day::timestamp at time zone s.timezone as date_from,
      (last_day + 1)::timestamp at time zone s.timezone as date_to,
      case when last_day - first_day <= 62 then 'day' else 'month' end as granularity
    from public.studios s
    where s.id = target_studio and last_day - first_day between 0 and 366
  ), paid as (
    select p.amount_minor, p.paid_at, date_trunc(r.granularity, p.paid_at at time zone r.timezone)::date as bucket
    from public.payments p join public.work_orders o on (p.studio_id, p.work_order_id) = (o.studio_id, o.id)
    join public.quotes q on (o.studio_id, o.quote_id) = (q.studio_id, q.id)
    cross join period r
    where p.studio_id = target_studio and p.paid_at >= r.date_from and p.paid_at < r.date_to and q.currency = report_currency
  ), dates as (
    select point::date as bucket from period r
    cross join lateral generate_series(date_trunc(r.granularity, first_day::timestamp), date_trunc(r.granularity, last_day::timestamp),
      case when r.granularity = 'day' then interval '1 day' else interval '1 month' end) as point
  ), completed as (
    select o.quote_id, o.total_minor, q.currency
    from public.work_orders o join public.quotes q on (o.studio_id, o.quote_id) = (q.studio_id, q.id)
    cross join period r
    where o.studio_id = target_studio and o.status = 'completed' and o.completed_at >= r.date_from and o.completed_at < r.date_to
  ), popularity as (
    select coalesce(s.name, i.description) as label, sum(i.quantity) as jobs
    from completed c join public.quote_items i on c.quote_id = i.quote_id and i.studio_id = target_studio
    left join public.services s on (i.studio_id, i.service_id) = (s.studio_id, s.id)
    group by coalesce(s.name, i.description)
    order by jobs desc, label limit 6
  ), today_agenda as (
    select a.id, a.starts_at, a.ends_at, a.status, c.full_name,
      concat_ws(' ', v.make, v.model) as vehicle, m.display_name as employee
    from public.appointments a join public.customers c on (a.studio_id, a.customer_id) = (c.studio_id, c.id)
    join public.vehicles v on (a.studio_id, a.vehicle_id) = (v.studio_id, v.id)
    left join public.memberships m on (a.studio_id, a.employee_id) = (m.studio_id, m.user_id)
    cross join period r
    where a.studio_id = target_studio and (a.starts_at at time zone r.timezone)::date = r.today and a.status <> 'cancelled'
    order by a.starts_at limit 12
  ), activity as (
    select 'quote' as kind, q.id, q.created_at as at, concat('Quotation Q-', q.number, ' created') as title
    from public.quotes q where q.studio_id = target_studio
    union all
    select 'work-order', o.id, o.completed_at, concat('Work order WO-', o.number, ' completed')
    from public.work_orders o where o.studio_id = target_studio and o.completed_at is not null
    union all
    select 'warranty', w.id, w.created_at, concat('Warranty W-', w.number, ' issued')
    from public.warranties w where w.studio_id = target_studio
  ), recent as (
    select a.* from activity a cross join period r where a.at >= r.date_from and a.at < r.date_to
    order by a.at desc limit 8
  ), urgent as (
    select w.id, w.number, w.expires_on, w.product, w.recipient->>'customer' as customer
    from public.warranties w cross join period r where w.studio_id = target_studio and w.revoked_at is null
      and w.installed_on <= r.today and w.expires_on between r.today and r.today + 30
    order by w.expires_on
  ), balances as (
    select coalesce(sum(o.total_minor - o.paid_minor), 0) as total
    from public.work_orders o join public.quotes q on (o.studio_id, o.quote_id) = (q.studio_id, q.id)
    where o.studio_id = target_studio and o.status <> 'cancelled' and q.currency = report_currency
  )
  select jsonb_build_object(
    'revenue', (select coalesce(sum(amount_minor), 0) from paid),
    'completed', (select count(*) from completed),
    'active_customers', (select count(*) from public.customers where studio_id = target_studio and archived_at is null and created_at < period.date_to),
    'upcoming', (select count(*) from public.appointments where studio_id = target_studio and starts_at >= greatest(now(), period.date_from)
      and starts_at < period.date_to and status not in ('cancelled', 'completed')),
    'average', (select coalesce(round(avg(total_minor)), 0) from completed where currency = report_currency),
    'outstanding', (select total from balances),
    'expiring', (select count(*) from urgent),
    'granularity', period.granularity,
    'trend', (select jsonb_agg(jsonb_build_object('date', d.bucket, 'value', coalesce(p.value, 0)) order by d.bucket)
      from dates d left join (select bucket, sum(amount_minor) as value from paid group by bucket) p on d.bucket = p.bucket),
    'popular', coalesce((select jsonb_agg(popularity order by jobs desc, label) from popularity), '[]'::jsonb),
    'appointments', coalesce((select jsonb_agg(today_agenda order by starts_at) from today_agenda), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(recent order by at desc) from recent), '[]'::jsonb),
    'warranties', coalesce((select jsonb_agg(w order by w.expires_on) from (select * from urgent limit 5) w), '[]'::jsonb),
    'currencies', coalesce((select jsonb_agg(distinct currency order by currency) from public.quotes where studio_id = target_studio), '[]'::jsonb)
  ) from period
$$;

revoke all on function public.studio_dashboard(uuid, date, date, text) from public, anon;
grant execute on function public.studio_dashboard(uuid, date, date, text) to authenticated;
