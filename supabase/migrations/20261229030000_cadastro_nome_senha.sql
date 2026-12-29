-- Cadastro de membros com nome e senha, sem e-mail acessível ao usuário.
-- As contas atuais, inclusive contas administrativas com e-mail, não são alteradas.

alter table public.profiles alter column phone drop not null;

create table public.member_login_aliases (
  user_id uuid primary key references auth.users(id) on delete cascade,
  normalized_name text not null check (length(normalized_name) between 3 and 140),
  auth_email text not null unique check (auth_email like '%@members.obpc.invalid'),
  created_at timestamptz not null default now()
);
alter table public.member_login_aliases enable row level security;
revoke all on public.member_login_aliases from public, anon, authenticated;
grant all on public.member_login_aliases to service_role;
create index member_login_aliases_name on public.member_login_aliases(normalized_name);

-- The marker is set only by the trusted Edge Function in app_metadata.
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

create table private.member_auth_rate_limits (
  bucket text primary key,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts > 0)
);
alter table private.member_auth_rate_limits enable row level security;
revoke all on table private.member_auth_rate_limits from public, anon, authenticated, service_role;

create or replace function public.consume_member_auth_limit(p_bucket text, p_max_attempts integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  attempt_count integer;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  if p_bucket is null or length(p_bucket) < 32 or p_max_attempts < 1 or p_max_attempts > 1000
     or p_window_seconds < 60 or p_window_seconds > 86400 then
    return false;
  end if;
  delete from private.member_auth_rate_limits where window_started_at < v_now - interval '1 day';
  insert into private.member_auth_rate_limits(bucket, window_started_at, attempts)
  values (p_bucket, v_now, 1)
  on conflict (bucket) do update set
    window_started_at = case
      when private.member_auth_rate_limits.window_started_at <= v_now - pg_catalog.make_interval(secs => p_window_seconds)
      then v_now else private.member_auth_rate_limits.window_started_at end,
    attempts = case
      when private.member_auth_rate_limits.window_started_at <= v_now - pg_catalog.make_interval(secs => p_window_seconds)
      then 1 else private.member_auth_rate_limits.attempts + 1 end
  returning attempts into attempt_count;
  return attempt_count <= p_max_attempts;
end;
$$;
revoke all on function public.consume_member_auth_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_member_auth_limit(text, integer, integer) to service_role;

notify pgrst, 'reload schema';
