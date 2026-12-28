create function public.seed_apex(owner_id uuid, technician_id uuid, front_desk_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  roster uuid[] := array[owner_id, technician_id, front_desk_id];
  customers uuid[] := '{}';
  vehicles uuid[] := '{}';
  services uuid[] := '{}';
  first_names text[] := array['Amelia','Matei','Lena','Noah','Irina','Jonas','Mara','Lucas','Nora','Darius',
    'Sofia','Elias','Anca','Felix','Milan','Eva','Theo','Alina','Victor','Clara','Nicolas','Ilinca','Leon','Tara','Andrei'];
  surnames text[] := array['Marin','Radu','Neumann','Ionescu','Baum','Keller','Stan','Fischer','Luca','Stoica',
    'Gruber','Petrescu','Weber','Popa','Schulz','Barbu','Anton','Dima','Klein','Voicu','Kraus','Muller','Oprea','Koch','Iacob'];
  makes text[] := array['Porsche','BMW','Audi','Mercedes-Benz','Volvo','Toyota','Mazda','Tesla','Land Rover','Volkswagen'];
  models text[] := array['911 Carrera','M340i','RS 6 Avant','C 300','XC60','GR Yaris','MX-5','Model 3','Defender 110','Golf R'];
  names text[] := array['Exterior detailing','Interior detailing','Paint correction','One-stage polishing',
    'Multi-stage polishing','Ceramic coating','Full-body PPF','Front-end PPF','Window tinting','Car wrapping',
    'Leather protection','Engine bay cleaning','Maintenance wash','Gloss and protect package','New car protection package'];
  prices integer[] := array[14000,17000,42000,28500,61000,100000,480000,170000,39000,210000,16000,9000,7500,43000,245000];
  durations integer[] := array[120,150,360,240,480,420,1440,720,240,1080,90,60,45,300,900];
  picked uuid;
  customer uuid;
  vehicle uuid;
  service uuid;
  quote uuid;
  job uuid;
  appt uuid;
  signed_total bigint;
  starts timestamptz;
  installed date;
  completed_at timestamptz;
  recipient jsonb;
  sample integer;
  index_no integer;
begin
  if cardinality(array(select distinct id from unnest(roster) as entry(id) where id is not null)) <> 3 then
    raise exception 'Three different demo users are required';
  end if;
  select id into target from public.studios where slug = 'apex-auto-detailing';
  if found then
    if not exists (select 1 from public.memberships where studio_id = target and user_id = owner_id and role = 'owner') then
      raise exception 'The Apex workspace already exists';
    end if;
    return target;
  end if;

  insert into public.studios (name, slug, email, phone, address, vat_bps, timezone, quote_terms, warranty_terms,
    opening_hours, booking_settings)
  values ('Apex Auto Detailing', 'apex-auto-detailing', 'hello@apex-detailing.example.invalid', '+40 370 000 100',
    '18 Atelier Lane, Brașov', 1900, 'Europe/Bucharest',
    'A deposit reserves the workshop slot. The balance is payable after inspection at pickup.',
    'Coverage applies to the installation and panels listed. Follow the maintenance schedule and contact the studio for inspection.',
    '{"Monday":{"open":"08:00","close":"18:00"},"Tuesday":{"open":"08:00","close":"18:00"},"Wednesday":{"open":"08:00","close":"18:00"},"Thursday":{"open":"08:00","close":"18:00"},"Friday":{"open":"08:00","close":"18:00"}}',
    '{"enabled":true,"headline":"Book with Apex Auto Detailing","description":"Tell us about your car and the work you have in mind."}')
  returning id into target;

  insert into public.memberships (studio_id, user_id, role, display_name, schedule) values
    (target, owner_id, 'owner', 'Alex Marin', '{"Monday":{"open":"08:00","close":"16:00"},"Tuesday":{"open":"08:00","close":"16:00"}}'),
    (target, technician_id, 'detailer', 'Emil Berger', '{"Wednesday":{"open":"09:00","close":"17:00"},"Thursday":{"open":"09:00","close":"17:00"}}'),
    (target, front_desk_id, 'receptionist', 'Raluca Petrescu', '{"Friday":{"open":"09:00","close":"17:00"}}');

  for index_no in 1..25 loop
    insert into public.customers (studio_id, full_name, email, phone, notes, created_at)
    values (target, first_names[index_no] || ' ' || surnames[index_no],
      'customer-' || index_no || '@apex-detailing.example.invalid', '+40 370 010 ' || lpad(index_no::text, 3, '0'),
      case when index_no % 4 = 0 then 'Prefers a morning drop-off.' else '' end, now() - make_interval(days => 240 - index_no))
    returning id into picked;
    customers := array_append(customers, picked);
  end loop;

  for index_no in 1..35 loop
    sample := 1 + (index_no - 1) % cardinality(makes);
    insert into public.vehicles (studio_id, customer_id, make, model, model_year, plate, mileage, color, maintenance_on)
    values (target, customers[1 + (index_no - 1) % cardinality(customers)], makes[sample], models[sample],
      2018 + index_no % 9, 'DF ' || lpad(index_no::text, 3, '0') || ' AX', 4500 + index_no * 2810,
      (array['Graphite','Pearl white','Midnight blue','Silver','British racing green'])[1 + index_no % 5],
      current_date + (index_no * 7))
    returning id into picked;
    vehicles := array_append(vehicles, picked);
  end loop;

  for index_no in 1..15 loop
    insert into public.services (studio_id, name, description, price_minor, materials_minor, duration_minutes, tax_bps)
    values (target, names[index_no],
      case index_no
        when 14 then 'Exterior decontamination, single-stage polish and a durable paint sealant.'
        when 15 then 'Front-end film, ceramic coating and interior leather protection.'
        else names[index_no] || ' with documented workshop check-in and quality inspection.'
      end,
      prices[index_no], round(prices[index_no] * 0.18), durations[index_no], 1900)
    returning id into picked;
    services := array_append(services, picked);
  end loop;

  for index_no in 1..50 loop
    vehicle := vehicles[1 + (index_no - 1) % cardinality(vehicles)];
    service := services[1 + (index_no - 1) % cardinality(services)];
    select customer_id into customer from public.vehicles where id = vehicle;
    starts := ((current_date + (case when index_no <= 36 then index_no * 4 - 147
      else (index_no - 37) / 3 end))::timestamp + make_interval(hours => 8 + (index_no % 3) * 3))
      at time zone 'Europe/Bucharest';
    insert into public.appointments (studio_id, customer_id, vehicle_id, employee_id, starts_at, ends_at, status, price_minor, notes)
    values (target, customer, vehicle, roster[1 + index_no % 3], starts, starts + interval '2 hours',
      (case when index_no <= 36 then 'completed' when index_no <= 42 then 'confirmed' else 'pending' end)::public.appointment_status,
      prices[1 + (index_no - 1) % cardinality(prices)], 'Demo workshop appointment.')
    returning id into appt;
    insert into public.appointment_services values (target, appt, service);
  end loop;

  for index_no in 1..20 loop
    vehicle := vehicles[index_no];
    sample := 1 + (index_no - 1) % 15;
    service := services[sample];
    select c.id, jsonb_build_object('customer', c.full_name, 'email', c.email, 'phone', c.phone, 'make', v.make, 'model', v.model, 'plate', v.plate)
      into customer, recipient
      from public.vehicles v join public.customers c on (v.studio_id,v.customer_id) = (c.studio_id,c.id) where v.id = vehicle;
    completed_at := now() - make_interval(days => (20 - index_no) * 6 + 1);
    insert into public.quotes (studio_id, customer_id, vehicle_id, currency, status, terms, accepted_at, created_at, recipient, deposit_minor)
    values (target, customer, vehicle, 'EUR', 'accepted', 'Balance due at pickup.', completed_at - interval '1 day',
      completed_at - interval '2 days', recipient, 5000) returning id into quote;
    insert into public.quote_items(studio_id, quote_id, description, quantity, unit_price_minor, tax_bps, service_id, position)
    values (target, quote, names[sample], 1, prices[sample], 1900, service, 1);
    signed_total := (public.quote_totals(target, quote)->>'total')::bigint;
    insert into public.work_orders(studio_id, quote_id, customer_id, vehicle_id, employee_id, status, total_minor, paid_minor, completed_at, created_at)
    values (target, quote, customer, vehicle, roster[1 + index_no % 3],
      (case when index_no <= 17 then 'completed' else 'in_progress' end)::public.appointment_status,
      signed_total, case when index_no <= 17 then signed_total else 5000 end,
      case when index_no <= 17 then completed_at else null end, completed_at - interval '1 day') returning id into job;
    insert into public.payments(studio_id, work_order_id, amount_minor, method, paid_at, recorded_by)
    values (target, job, case when index_no <= 17 then signed_total else 5000 end, 'card', completed_at, owner_id);
    perform public.record_quote_version(target, quote, 'Imported completed demo quotation');
  end loop;

  for index_no in 1..10 loop
    vehicle := vehicles[index_no];
    select c.id, jsonb_build_object('customer', c.full_name, 'make', v.make, 'model', v.model, 'plate', v.plate)
      into customer, recipient
      from public.vehicles v join public.customers c on (v.studio_id,v.customer_id) = (c.studio_id,c.id) where v.id = vehicle;
    installed := case when index_no <= 3 then current_date - interval '1 year' + make_interval(days => index_no * 6)
      else current_date - make_interval(days => index_no * 9) end;
    insert into public.warranties (studio_id, customer_id, vehicle_id, type, manufacturer, product, batch, installed_on, expires_on,
      maintenance_on, panels, terms, maintenance_requirements, installer, recipient, coverage_months, maintenance_months, created_at)
    values (target, customer, vehicle, (array['ppf','ceramic','tint','wrap']::public.warranty_type[])[1 + index_no % 4],
      'Apex Materials', (array['Shield 150','Ceramic Prime','Solar 35','Satin Series'])[1 + index_no % 4], 'AX-' || index_no,
      installed, installed + make_interval(months => case when index_no <= 3 then 12 else 60 end), installed + interval '6 months',
      'Hood, front fenders and front bumper', 'Installation coverage is valid subject to regular maintenance.',
      'Hand wash with a pH-neutral shampoo. Schedule a studio inspection every six months.', 'Emil Berger',
      recipient, case when index_no <= 3 then 12 else 60 end, 6, installed::timestamp);
  end loop;

  return target;
end;
$$;
revoke all on function public.seed_apex(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.seed_apex(uuid, uuid, uuid) to service_role;
