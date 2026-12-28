begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(13);

insert into auth.users (id, email) values
  ('40000000-0000-4000-8000-000000000001', 'billing-owner@example.invalid'),
  ('40000000-0000-4000-8000-000000000002', 'billing-staff@example.invalid');
insert into public.studios (id, name, slug)
values ('40000000-0000-4000-8000-000000000003', 'Billing Studio', 'billing-test');
insert into public.memberships (studio_id,user_id,role,display_name)
values ('40000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000001','owner','Owner');
select set_config('detailflow.billing_studio', '40000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000001', true);

select ok((select trial_ends_at - now() = interval '14 days' from public.studio_subscriptions
  where studio_id = current_setting('detailflow.billing_studio')::uuid), 'A new studio gets a fourteen-day trial');

set local role authenticated;
select is(public.studio_entitlements(current_setting('detailflow.billing_studio')::uuid)->>'plan', 'business', 'The trial includes Business features');
select throws_ok($$select public.reserve_checkout(current_setting('detailflow.billing_studio')::uuid, 'starter', 'cus_fixture')$$,
  '42501', null, 'A browser cannot set a Stripe customer reference');

set local role service_role;
select ok(public.reserve_checkout(current_setting('detailflow.billing_studio')::uuid, 'starter', 'cus_fixture') is not null,
  'A verified server can reserve checkout');
select is(public.reserve_checkout(current_setting('detailflow.billing_studio')::uuid, 'business', 'cus_fixture'), null::jsonb,
  'Concurrent plan changes cannot start another checkout');
select ok(public.apply_stripe_subscription('evt_fixture_active', 100, current_setting('detailflow.billing_studio')::uuid,
  'cus_fixture','sub_fixture','starter','active',now()+interval '30 days'), 'A verified Stripe event enables the purchased plan');
select ok(public.apply_stripe_subscription('evt_fixture_active', 100, current_setting('detailflow.billing_studio')::uuid,
  'cus_fixture','sub_fixture','starter','active',now()+interval '30 days'), 'Replayed Stripe events are idempotent');
select ok(public.apply_stripe_subscription('evt_fixture_old', 90, current_setting('detailflow.billing_studio')::uuid,
  'cus_fixture','sub_fixture','business','active',now()+interval '30 days'), 'Out-of-order events are acknowledged');

set local role authenticated;
select is(public.studio_entitlements(current_setting('detailflow.billing_studio')::uuid)->>'plan', 'starter', 'An older event cannot overwrite the current plan');
select throws_ok($$select public.advanced_analytics(current_setting('detailflow.billing_studio')::uuid, now()-interval '1 day',now())$$,
  '42501', null, 'The advanced report is gated on the server');
select lives_ok(
  $$insert into public.locations (studio_id,name) values (current_setting('detailflow.billing_studio')::uuid,'Primary')$$,
  'Starter supports a primary location');
select throws_ok(
  $$insert into public.locations (studio_id,name) values (current_setting('detailflow.billing_studio')::uuid,'Second')$$,
  'P0003', null, 'Multiple locations require Business');

reset role;
select throws_ok(
  $$insert into public.memberships (studio_id,user_id,role,display_name) values (
    current_setting('detailflow.billing_studio')::uuid,'40000000-0000-4000-8000-000000000002','detailer','Staff'
  )$$, 'P0003', null, 'Starter allows only one employee');

select * from finish();
rollback;
