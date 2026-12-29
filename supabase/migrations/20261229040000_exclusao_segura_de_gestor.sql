create or replace function public.admin_delete_member(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_role text;
  target_status text;
  approved_admin_count integer;
begin
  if not private.admin() then
    raise exception 'Only approved administrators may delete accounts.' using errcode = '42501';
  end if;
  if target is null then
    raise exception 'A target account is required.' using errcode = '22004';
  end if;
  if target = (select auth.uid()) then
    raise exception 'An administrator cannot delete their own account here.' using errcode = '42501';
  end if;
  select p.role, p.status into target_role, target_status
  from public.profiles p where p.id = target;
  if not found then
    raise exception 'The account was not found.' using errcode = 'P0002';
  end if;
  if target_role = 'admin' and target_status = 'approved' then
    select count(*) into approved_admin_count
    from public.profiles p where p.role = 'admin' and p.status = 'approved';
    if approved_admin_count <= 1 then
      raise exception 'The last approved administrator cannot be deleted.' using errcode = '42501';
    end if;
  end if;
  delete from auth.users u where u.id = target;
  if not found then
    raise exception 'The authentication account was not found.' using errcode = 'P0002';
  end if;
end;
$function$;
revoke all on function public.admin_delete_member(uuid) from public, anon;
grant execute on function public.admin_delete_member(uuid) to authenticated;
notify pgrst, 'reload schema';
