-- Reuse the existing independent donation record; do not copy offering data.
alter table public.donation_options add column display_name text, add column pix_email text, add column merchant_city text, add column suggested_amounts text;
grant update(display_name,pix_email,merchant_city,suggested_amounts) on public.donation_options to authenticated;
create table public.calendar_exceptions(
 id uuid primary key default gen_random_uuid(), exception_date date not null,
 occurrence_id text not null default '*' check(length(occurrence_id) between 1 and 100),
 title text not null check(length(trim(title)) between 1 and 200),
 description text check(length(description)<=3000), created_at timestamptz not null default now(),
 unique(exception_date,occurrence_id)
);
alter table public.calendar_exceptions enable row level security;
revoke all on public.calendar_exceptions from anon,authenticated;
grant select on public.calendar_exceptions to anon,authenticated;
grant insert(exception_date,occurrence_id,title,description),update(exception_date,occurrence_id,title,description),delete on public.calendar_exceptions to authenticated;
create policy read_calendar_exceptions on public.calendar_exceptions for select to anon,authenticated using(true);
create policy manage_calendar_exceptions on public.calendar_exceptions for all to authenticated using((select private.admin())) with check((select private.admin()));
create trigger audit_calendar_exceptions after insert or update or delete on public.calendar_exceptions for each row execute function private.audit_admin_operation();

-- Only reading published worship content is expanded; write policies are retained.
create policy approved_rehearsal_playlists on public.worship_playlists for select to authenticated using((select private.approved()) and state='published' and published_at is not null);
create policy approved_rehearsal_songs on public.worship_songs for select to authenticated using((select private.approved()));
create policy approved_rehearsal_videos on public.worship_videos for select to authenticated using((select private.approved()));
create policy approved_rehearsals on public.rehearsals for select to authenticated using((select private.approved()));
create policy approved_playlist_materials on public.worship_playlist_songs for select to authenticated using(exists(select 1 from public.worship_playlists p where p.id=playlist_id and p.state='published' and p.published_at is not null) and (select private.approved()));
create policy approved_rehearsal_materials on public.rehearsal_songs for select to authenticated using((select private.approved()));

alter table public.prayer_requests alter column anonymous set default false;
-- Legacy anonymous prayers remain untouched. New prayers are identified server-side.
alter table public.prayer_requests add column user_id uuid references public.profiles(id) on delete set null;
create index prayer_sender_idx on public.prayer_requests(user_id);
create function private.identify_prayer() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not private.approved() then raise exception 'Cadastro aprovado obrigatório'; end if;
 if new.anonymous then raise exception 'Pedidos novos devem ser identificados' using errcode='23514'; end if;
 new.user_id:=auth.uid();
 select full_name into new.name from public.profiles where id=new.user_id;
 new.anonymous:=false;
 return new;
end $$;
revoke all on function private.identify_prayer() from public,anon,authenticated;
create trigger identify_prayer before insert on public.prayer_requests for each row execute function private.identify_prayer();

-- Authenticated admins only; recipients derive from protected profiles, never browser metadata.
create table private.birthday_notices(
 recipient uuid not null references public.profiles(id) on delete cascade,
 member_id uuid not null references public.profiles(id) on delete cascade,
 notice_date date not null, primary key(recipient,member_id,notice_date)
);
alter table private.birthday_notices enable row level security;
revoke all on private.birthday_notices from public,anon,authenticated;
create function private.notify_birthdays() returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 with fresh as (
 insert into private.birthday_notices(recipient,member_id,notice_date)
 select a.id,p.id,(now() at time zone 'America/Sao_Paulo')::date
 from public.profiles a cross join public.profiles p
 where a.role='admin' and a.status='approved' and p.status='approved'
 and to_char(p.birth_date,'MM-DD')=to_char(now() at time zone 'America/Sao_Paulo','MM-DD')
 on conflict do nothing returning *
 )
 insert into public.notifications(title,description,user_id,category,related_path,send_push)
 select 'Aniversariante de hoje',p.full_name||' faz aniversário hoje.',f.recipient,'Informações administrativas','/app/painel/aniversariantes',false
 from fresh f join public.profiles p on p.id=f.member_id;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function private.notify_birthdays() from public,anon,authenticated;

-- New accounts require contact and birthday; existing profiles are preserved.
create function private.validate_new_member() returns trigger language plpgsql set search_path='' as $$
begin
 if new.birth_date is null or new.birth_date>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'Informe a data de nascimento' using errcode='23514'; end if;
 if coalesce(regexp_replace(new.phone,'[^0-9]','','g'),'') !~ '^[0-9]{10,15}$' then raise exception 'Informe telefone com DDD' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function private.validate_new_member() from public,anon,authenticated;
create trigger validate_new_member before insert on public.profiles for each row execute function private.validate_new_member();
notify pgrst,'reload schema';
