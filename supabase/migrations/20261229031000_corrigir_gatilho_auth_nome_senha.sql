-- auth.users exposes trusted app metadata as raw_app_meta_data.
create or replace function private.register_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_anonymous then return new; end if;
  if new.raw_app_meta_data ->> 'obpc_auth_method' = 'member_name_password' then
    insert into public.profiles(id, full_name, phone, birth_date, email)
    values (new.id, trim(new.raw_user_meta_data ->> 'full_name'), null, null, null);
    return new;
  end if;
  if new.email is null then raise exception 'E-mail obrigatório'; end if;
  if new.invited_at is not null and not (new.raw_user_meta_data ? 'full_name') then return new; end if;
  insert into public.profiles(id, full_name, phone, birth_date, email)
  values (new.id, trim(new.raw_user_meta_data ->> 'full_name'), trim(new.raw_user_meta_data ->> 'phone'),
    nullif(new.raw_user_meta_data ->> 'birth_date', '')::date, new.email);
  return new;
end;
$$;
revoke all on function private.register_profile() from public, anon, authenticated;
