begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(6);

insert into auth.users (id, email) values ('20000000-0000-4000-8000-000000000001', 'scheduler@example.invalid');
insert into public.studios (id, name, slug) values ('20000000-0000-4000-8000-000000000002', 'Calendar Studio', 'calendar-test');
insert into public.memberships (studio_id, user_id, role, display_name) values (
  '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'owner', 'Scheduler'
);
insert into public.customers (id, studio_id, full_name) values
  ('20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'Test Driver');
insert into public.vehicles (id, studio_id, customer_id, make, model) values
  ('20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', 'Audi', 'A4');
insert into public.services (id, studio_id, name, price_minor, duration_minutes, tax_bps) values
  ('20000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002', 'Exterior wash', 5000, 60, 1900);

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select set_config('detailflow.appointment_test_changes', '{
  "customer_id":"20000000-0000-4000-8000-000000000003", "vehicle_id":"20000000-0000-4000-8000-000000000004",
  "employee_id":"20000000-0000-4000-8000-000000000001", "starts_at":"2026-10-12T08:00:00Z",
  "ends_at":"2026-10-12T09:00:00Z", "status":"confirmed", "price_minor":5000, "notes":""
}', true);

select lives_ok(
  $$select public.save_appointment('20000000-0000-4000-8000-000000000002', null,
    current_setting('detailflow.appointment_test_changes')::jsonb, array['20000000-0000-4000-8000-000000000005'::uuid])$$,
  'An appointment and its selected services can be saved'
);
select is((select count(*) from public.appointment_services), 1::bigint, 'The service is attached');
select throws_ok(
  $$select public.save_appointment('20000000-0000-4000-8000-000000000002', null,
    current_setting('detailflow.appointment_test_changes')::jsonb, array['20000000-0000-4000-8000-000000000005'::uuid])$$,
  '23P01', null, 'A conflicting appointment fails at the database'
);
select is((select count(*) from public.appointments), 1::bigint, 'The rejected appointment was rolled back');
select ok(public.move_appointment('20000000-0000-4000-8000-000000000002', (select id from public.appointments),
  '2026-10-12T08:00:00Z', '2026-10-13T08:00:00Z'), 'An authorized reschedule succeeds');
select is((select ends_at from public.appointments), '2026-10-13T09:00:00Z'::timestamptz, 'Rescheduling preserves duration');

select * from finish();
rollback;
