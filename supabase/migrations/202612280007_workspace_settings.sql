create table public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios on delete cascade,
  email text not null,
  role public.staff_role not null check (role <> 'owner'),
  display_name text not null,
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index team_invites_studio on public.team_invitations (studio_id, created_at desc);
alter table public.team_invitations enable row level security;
revoke all on public.team_invitations from anon, authenticated;
grant select on public.team_invitations to authenticated;
create policy team_invites_visible on public.team_invitations for select to authenticated
  using (public.studio_role(studio_id) in ('owner', 'manager'));
create trigger audit_team_invites after insert or update or delete on public.team_invitations
  for each row execute function public.audit_change();

create function public.invite_teammate(target_studio uuid, invite_email text, invite_name text, invite_role public.staff_role)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  staff public.staff_role := public.studio_role(target_studio);
  invitation uuid;
begin
  if staff is null or staff not in ('owner', 'manager') or invite_role = 'owner' or (staff = 'manager' and invite_role = 'manager') then
    raise exception 'Invitation access denied' using errcode = '42501';
  end if;
  if char_length(invite_email) not between 3 and 254 or strpos(invite_email, '@') = 0 or char_length(btrim(invite_name)) not between 1 and 120 then
    raise exception 'Invalid invitation' using errcode = '22023';
  end if;
  perform 1 from public.studios where id = target_studio for update;
  if exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
    where m.studio_id = target_studio and lower(u.email) = lower(btrim(invite_email))) then
    raise exception 'Employee already belongs to this studio' using errcode = '23505';
  end if;
  update public.team_invitations set revoked_at = now()
    where studio_id = target_studio and email = lower(btrim(invite_email)) and accepted_at is null and revoked_at is null;
  insert into public.team_invitations (studio_id, email, display_name, role)
    values (target_studio, lower(btrim(invite_email)), btrim(invite_name), invite_role) returning token into invitation;
  return invitation;
end;
$$;

create function public.accept_team_invite(invite_token uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  invitation public.team_invitations;
  target_slug text;
begin
  if auth.uid() is null then raise exception 'Sign in to accept this invitation' using errcode = '42501'; end if;
  select * into invitation from public.team_invitations where token = invite_token and revoked_at is null and expires_at > now();
  if not found or not exists (
    select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null and lower(email) = invitation.email
  ) then return null; end if;
  select slug into target_slug from public.studios where id = invitation.studio_id for update;
  select * into invitation from public.team_invitations where token = invite_token and revoked_at is null and expires_at > now() for update;
  if not found then return null; end if;
  if invitation.accepted_at is not null then
    if exists (select 1 from public.memberships where studio_id = invitation.studio_id and user_id = auth.uid()) then return target_slug; end if;
    return null;
  end if;

  insert into public.memberships (studio_id, user_id, role, display_name)
    values (invitation.studio_id, auth.uid(), invitation.role, invitation.display_name)
    on conflict (studio_id, user_id) do nothing;
  update public.team_invitations set accepted_at = now() where id = invitation.id;
  return target_slug;
end;
$$;

create function public.manage_teammate(target_studio uuid, target_user uuid, next_role public.staff_role, hours jsonb, remove_member boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  staff public.staff_role := public.studio_role(target_studio);
  current_role public.staff_role;
begin
  if staff is null or staff not in ('owner', 'manager') then raise exception 'Team access denied' using errcode = '42501'; end if;
  perform 1 from public.studios where id = target_studio for update;
  select role into current_role from public.memberships where studio_id = target_studio and user_id = target_user;
  if not found then return false; end if;
  if (current_role = 'owner' and (remove_member or next_role is distinct from 'owner'))
    or (next_role = 'owner' and current_role <> 'owner')
    or (staff = 'manager' and (current_role in ('owner', 'manager') or next_role = 'manager')) then
    raise exception 'Team access denied' using errcode = '42501';
  end if;
  if remove_member then
    delete from public.memberships where studio_id = target_studio and user_id = target_user;
  else
    update public.memberships set role = next_role, schedule = hours where studio_id = target_studio and user_id = target_user;
  end if;
  insert into public.audit_events (studio_id, actor_id, entity, record_id, operation)
    values (target_studio, auth.uid(), 'memberships', target_user, case when remove_member then 'DELETE' else 'UPDATE' end);
  return true;
end;
$$;

revoke all on function public.invite_teammate(uuid, text, text, public.staff_role), public.accept_team_invite(uuid),
  public.manage_teammate(uuid, uuid, public.staff_role, jsonb, boolean) from public, anon;
grant execute on function public.invite_teammate(uuid, text, text, public.staff_role), public.accept_team_invite(uuid),
  public.manage_teammate(uuid, uuid, public.staff_role, jsonb, boolean) to authenticated;

create function public.validate_studio_timezone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Invalid time zone' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger validate_timezone before insert or update of timezone on public.studios
  for each row execute function public.validate_studio_timezone();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-branding', 'studio-branding', false, 1048576, array['image/jpeg','image/png','image/webp']);

create policy read_studio_brand on storage.objects for select to authenticated using (
  bucket_id = 'studio-branding' and exists (
    select 1 from public.studios s where storage.objects.name = s.id::text || '/logo'
  )
);
create policy create_studio_brand on storage.objects for insert to authenticated with check (
  bucket_id = 'studio-branding' and exists (
    select 1 from public.studios s where storage.objects.name = s.id::text || '/logo' and public.studio_role(s.id) in ('owner', 'manager')
  )
);
create policy update_studio_brand on storage.objects for update to authenticated
  using (bucket_id = 'studio-branding' and exists (
    select 1 from public.studios s where storage.objects.name = s.id::text || '/logo' and public.studio_role(s.id) in ('owner', 'manager')
  ))
  with check (bucket_id = 'studio-branding' and exists (
    select 1 from public.studios s where storage.objects.name = s.id::text || '/logo' and public.studio_role(s.id) in ('owner', 'manager')
  ));
