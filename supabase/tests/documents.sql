begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(13);

insert into auth.users (id, email) values ('30000000-0000-4000-8000-000000000001', 'documents@example.invalid');
insert into public.studios (id, name, slug) values ('30000000-0000-4000-8000-000000000002', 'Document Studio', 'documents-test');
insert into public.memberships (studio_id, user_id, role, display_name) values (
  '30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'owner', 'Installer'
);
insert into public.customers (id, studio_id, full_name, email) values (
  '30000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002', 'Driver', 'driver@example.invalid'
);
insert into public.vehicles (id, studio_id, customer_id, make, model) values (
  '30000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'Volvo', 'V60'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
select set_config('detailflow.test_studio', '30000000-0000-4000-8000-000000000002', true);
select set_config('detailflow.test_quote', public.save_quote(current_setting('detailflow.test_studio')::uuid, null, '{
  "customer_id":"30000000-0000-4000-8000-000000000003", "vehicle_id":"30000000-0000-4000-8000-000000000004",
  "discount_bps":1000, "deposit_minor":5000, "terms":"Test terms"
}', '[{"description":"Polish","quantity":2,"unit_price_minor":10000,"tax_bps":1900}]')::text, true);
select set_config('detailflow.test_quote_token', (select public_token::text from public.quotes), true);
select is((public.quote_totals(current_setting('detailflow.test_studio')::uuid, current_setting('detailflow.test_quote')::uuid)->>'total')::int,
  21420, 'Applies per-line discount and then VAT in minor units');

set local role service_role;
select is(public.get_public_quote(current_setting('detailflow.test_quote_token')::uuid), null::jsonb, 'Draft quotes are never public');

set local role authenticated;
select ok(public.publish_quote(current_setting('detailflow.test_studio')::uuid, current_setting('detailflow.test_quote')::uuid), 'Owner publishes approval link');

set local role service_role;
select is(public.get_public_quote(current_setting('detailflow.test_quote_token')::uuid) #>> '{recipient,email}', null::text, 'Public quote omits email');
select ok(public.respond_to_quote(current_setting('detailflow.test_quote_token')::uuid, true), 'Approval link accepts a published quote');
select ok(not public.respond_to_quote(current_setting('detailflow.test_quote_token')::uuid, false), 'A response cannot overwrite acceptance');

set local role authenticated;
select set_config('detailflow.test_work_order',
  public.convert_quote(current_setting('detailflow.test_studio')::uuid, current_setting('detailflow.test_quote')::uuid)::text, true);
select is(public.convert_quote(current_setting('detailflow.test_studio')::uuid, current_setting('detailflow.test_quote')::uuid),
  current_setting('detailflow.test_work_order')::uuid, 'Quotation conversion is idempotent');
select ok(public.record_payment(current_setting('detailflow.test_studio')::uuid, current_setting('detailflow.test_work_order')::uuid,
  '30000000-0000-4000-8000-000000000005', 5000, 'card'), 'Payment can be recorded');
select ok(public.record_payment(current_setting('detailflow.test_studio')::uuid, current_setting('detailflow.test_work_order')::uuid,
  '30000000-0000-4000-8000-000000000005', 5000, 'card'), 'Payment requests can be retried');
select is((select paid_minor from public.work_orders), 5000::bigint, 'A payment retry does not increase the paid balance');

select public.issue_warranty(current_setting('detailflow.test_studio')::uuid, '{
  "customer_id":"30000000-0000-4000-8000-000000000003", "vehicle_id":"30000000-0000-4000-8000-000000000004",
  "type":"ppf", "manufacturer":"Test Film", "product":"Clear", "batch":"LOT-10", "installer":"Installer",
  "installed_on":"2030-01-31", "coverage_months":12, "maintenance_months":1, "panels":"Front bumper",
  "terms":"Test terms", "maintenance_requirements":"Inspection"
}');
select is((select maintenance_on from public.warranties), '2030-02-28'::date, 'Maintenance uses calendar months');
select is((select expires_on from public.warranties), '2031-01-31'::date, 'Expiry uses the warranty term');
select set_config('detailflow.test_warranty_token', (select public_token::text from public.warranties), true);
set local role service_role;
select is(public.verify_warranty(current_setting('detailflow.test_warranty_token')::uuid)->>'recipient', null::text, 'Public warranty response omits customer identity');

select * from finish();
rollback;
