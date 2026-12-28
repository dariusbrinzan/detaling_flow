revoke all on function public.get_public_quote(uuid), public.respond_to_quote(uuid, boolean), public.verify_warranty(uuid)
  from public, anon, authenticated;
grant execute on function public.get_public_quote(uuid), public.respond_to_quote(uuid, boolean), public.verify_warranty(uuid) to service_role;
