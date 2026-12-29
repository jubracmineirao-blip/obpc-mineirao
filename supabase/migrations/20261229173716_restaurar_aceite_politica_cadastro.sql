-- Restore policy acceptance for legacy email registrations while retaining the trusted name/password flow.
-- Existing internal aliases are marked from the service-managed alias table before enforcing the guard.
update auth.users as users
set raw_app_meta_data = coalesce(users.raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('obpc_auth_method', 'member_name_password')
from public.member_login_aliases as aliases
where aliases.user_id = users.id
  and users.raw_app_meta_data ->> 'obpc_auth_method' is distinct from 'member_name_password';

create or replace function private.register_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  configured_version text;
  accepted_version text;
begin
  if new.is_anonymous then return new; end if;
  if new.raw_app_meta_data ->> 'obpc_auth_method' = 'member_name_password' then
    insert into public.profiles(id, full_name, phone, birth_date, email)
    values (new.id, trim(new.raw_user_meta_data ->> 'full_name'), null, null, null);
    return new;
  end if;
  if new.email is null then raise exception 'E-mail obrigatório'; end if;
  if new.invited_at is not null and not (new.raw_user_meta_data ? 'full_name') then return new; end if;

  select settings.policy_version into configured_version
  from public.church_settings as settings
  where settings.singleton;

  if configured_version is not null then
    accepted_version := new.raw_user_meta_data ->> 'policy_version';
    if accepted_version is distinct from configured_version then
      raise exception 'Aceite a versão atual dos termos e da política de privacidade';
    end if;
  end if;

  insert into public.profiles(id, full_name, phone, birth_date, email, gender, policy_version, accepted_at)
  values (
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(new.raw_user_meta_data ->> 'birth_date', '')::date,
    new.email,
    nullif(new.raw_user_meta_data ->> 'gender', ''),
    accepted_version,
    case when accepted_version is not null then now() end
  );
  return new;
end;
$$;
revoke all on function private.register_profile() from public, anon, authenticated;
