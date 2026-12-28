begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(12);

insert into auth.users (id, email) values ('50000000-0000-4000-8000-000000000001', 'booking-owner@example.invalid');
insert into public.studios (id, name, slug, booking_settings, notification_preferences)
values ('50000000-0000-4000-8000-000000000002', 'Booking Studio', 'booking-test',
  '{"enabled":true}', '{"appointment_confirmation":true,"appointment_reminder":true}');
insert into public.memberships (studio_id,user_id,role,display_name)
values ('50000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','owner','Owner');
insert into public.services (id, studio_id, name, price_minor, duration_minutes, tax_bps)
values ('50000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000002','Wash',5000,90,1900);
select set_config('request.jwt.claim.sub', '50000000-0000-4000-8000-000000000001', true);
select set_config('detailflow.booking_studio', '50000000-0000-4000-8000-000000000002', true);

set local role anon;
select is(public.get_public_booking('booking-test')->>'name', 'Booking Studio', 'Public clients can see published booking options');
select throws_ok($$select public.request_booking('booking-test','{}')$$, '42501', null, 'The public write requires the rate-limited application path');
select throws_ok($$select public.get_public_quote(gen_random_uuid())$$, '42501', null, 'Public quote reads require the rate-limited application path');

set local role service_role;
select ok(public.consume_rate_limit(repeat('a',64), 1, 86400), 'The first booking attempt within the window is allowed');
select ok(not public.consume_rate_limit(repeat('a',64), 1, 86400), 'A repeated booking attempt is blocked');
select set_config('detailflow.booking_request', public.request_booking('booking-test', jsonb_build_object(
  'full_name','Casey Cole','email','casey@example.invalid','phone','0700000000',
  'make','Mazda','model','MX-5','service_id','50000000-0000-4000-8000-000000000003','requested_at',now()+interval '12 hours'
))::text, true);

set local role authenticated;
select set_config('detailflow.booking_appointment', public.review_booking(current_setting('detailflow.booking_studio')::uuid,
  current_setting('detailflow.booking_request')::uuid, 'confirm', now()+interval '12 hours', null)::text, true);
select is((select status from public.booking_requests), 'confirmed', 'Review confirms and links the appointment atomically');
select is((select count(id) from public.notification_outbox where event = 'appointment_confirmation'), 1::bigint,
  'Confirmation is queued without calling an email provider');
select is(public.review_booking(current_setting('detailflow.booking_studio')::uuid,
  current_setting('detailflow.booking_request')::uuid, 'confirm', now()+interval '12 hours', null),
  current_setting('detailflow.booking_appointment')::uuid, 'Confirming an already-reviewed request is idempotent');

set local role service_role;
select public.schedule_studio_reminders();
select public.schedule_studio_reminders();
select is((select count(*) from public.notification_outbox where studio_id = current_setting('detailflow.booking_studio')::uuid
  and event = 'appointment_reminder'), 1::bigint, 'Scheduled reminders are idempotent');
select set_config('detailflow.delivery_claim', gen_random_uuid()::text, true);
select is((select count(*) from public.claim_notifications(current_setting('detailflow.delivery_claim')::uuid,30)
  where studio_id = current_setting('detailflow.booking_studio')::uuid), 2::bigint, 'The worker can claim both pending notifications');
select ok(public.complete_notification((select id from public.notification_outbox where studio_id = current_setting('detailflow.booking_studio')::uuid
  and event = 'appointment_confirmation'), current_setting('detailflow.delivery_claim')::uuid, 'suppressed', null, 'Demo mode'),
  'A demo worker suppresses a claimed notification');
select is((select status from public.notification_outbox where studio_id = current_setting('detailflow.booking_studio')::uuid
  and event = 'appointment_confirmation'), 'suppressed', 'Demo suppression is persisted');

select * from finish();
rollback;
