begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(10);

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'owner-one@example.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'owner-two@example.invalid'),
  ('10000000-0000-4000-8000-000000000003', 'detailer@example.invalid');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select lives_ok(
  $$select public.create_studio('Studio One', 'tenant-test-one', 'Owner One')$$,
  'An authenticated user can create a studio and become its owner'
);
insert into public.customers (studio_id, full_name)
values ((select id from public.studios where slug = 'tenant-test-one'), 'First customer');

select is((select count(*) from public.customers), 1::bigint, 'The owner sees their customer');
select is((select count(*) from public.audit_events where entity = 'customers' and operation = 'INSERT'),
  1::bigint, 'Customer creation is audited');

reset role;
insert into public.memberships (studio_id, user_id, role, display_name)
select id, '10000000-0000-4000-8000-000000000003', 'detailer', 'Detailer'
from public.studios where slug = 'tenant-test-one';
select set_config('detailflow.test_studio', (select id::text from public.studios where slug = 'tenant-test-one'), true);
select set_config('detailflow.test_customer', (select id::text from public.customers where full_name = 'First customer'), true);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select public.create_studio('Studio Two', 'tenant-test-two', 'Owner Two');
select is((select count(*) from public.customers), 0::bigint, 'Another studio sees no customer information');
select throws_ok(
  $$insert into public.customers (studio_id, full_name) values (current_setting('detailflow.test_studio')::uuid, 'Blocked')$$,
  '42501', null, 'A tenant cannot insert records into a different tenant'
);
select throws_ok(
  $$insert into public.vehicles (studio_id, customer_id, make, model)
    values ((select id from public.studios where slug = 'tenant-test-two'), current_setting('detailflow.test_customer')::uuid, 'Audi', 'A4')$$,
  '23503', null, 'A vehicle cannot reference a customer from another tenant'
);
select is((select count(*) from public.audit_events), 0::bigint, 'Another studio sees no audit entries');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select is((select count(*) from public.customers), 1::bigint, 'A detailer can view assigned studio customers');
select throws_ok(
  $$insert into public.customers (studio_id, full_name) values (current_setting('detailflow.test_studio')::uuid, 'Blocked')$$,
  '42501', null, 'A detailer cannot create a customer'
);
select is((select count(*) from public.audit_events), 0::bigint, 'A detailer cannot view audit entries');

select * from finish();
rollback;
