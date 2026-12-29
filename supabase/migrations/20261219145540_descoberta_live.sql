create table private.live_discovery(channel text primary key,checked_at timestamptz not null default now());
revoke all on private.live_discovery from public,anon,authenticated;
create function private.claim_live_discovery(target_channel text) returns boolean language plpgsql security definer set search_path='' as $$
declare claimed boolean;
begin
 if target_channel !~ '^UC[A-Za-z0-9_-]{22}$' then return false; end if;
 insert into private.live_discovery(channel,checked_at) values(target_channel,now()) on conflict(channel) do update set checked_at=excluded.checked_at where private.live_discovery.checked_at < now()-interval '30 minutes' returning true into claimed;
 return coalesce(claimed,false);
end; $$;
create function public.claim_live_discovery(target_channel text) returns boolean language sql security invoker set search_path='' as $$ select private.claim_live_discovery(target_channel); $$;
revoke all on function private.claim_live_discovery(text),public.claim_live_discovery(text) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.claim_live_discovery(text),public.claim_live_discovery(text) to service_role;
notify pgrst,'reload schema';
