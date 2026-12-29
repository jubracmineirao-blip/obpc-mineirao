-- New applicants use a Supabase anonymous identity bound to their current device.
-- Existing email/password accounts and their profile data remain unchanged.
alter table public.profiles alter column email drop not null;
drop trigger if exists validate_new_member on public.profiles;

create or replace function public.submit_member_application(person_name text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  holder uuid := (select auth.uid());
begin
  if holder is null or (select auth.jwt() ->> 'is_anonymous') is distinct from 'true' then
    raise insufficient_privilege;
  end if;
  if person_name is null or char_length(trim(person_name)) not between 3 and 140 then
    raise exception 'Informe seu nome completo.' using errcode = '22023';
  end if;

  insert into public.profiles (id, full_name, phone, email, status, role)
  values (holder, trim(person_name), null, null, 'pending', 'member')
  on conflict (id) do update
    set full_name = excluded.full_name, status = 'pending'
    where public.profiles.status in ('pending','rejected') and public.profiles.role = 'member';

  if not found then
    raise exception 'Esta identidade já está aprovada ou suspensa. Procure a gestão da igreja.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.submit_member_application(text) from public, anon, authenticated;
grant execute on function public.submit_member_application(text) to authenticated;

comment on function public.submit_member_application(text) is
  'Registers a pending church membership request for the caller anonymous Supabase identity; cannot grant approval or privileges.';
