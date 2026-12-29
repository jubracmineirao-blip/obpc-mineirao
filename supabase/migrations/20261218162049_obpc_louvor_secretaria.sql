
alter table public.institutional_pix add column display_name text;
update public.institutional_pix set display_name='OBPC MINEIRÃO',recipient='OBPC MINEIRÃO',pix_key='obpcmineirao23@gmail.com';
grant update(display_name) on public.institutional_pix to authenticated;

update public.departments set leader_label='Benedito Pedroso' where title='UMASBRAC';
update public.departments set leader_label='Elisangela Pedroso',description=concat_ws(E'\n',nullif(description,''),'Intercessão todas as terças-feiras. Após a Intercessão, ocorre o ensaio da UFEBRAC. Horários a confirmar.') where title='Intercessão';
update public.departments set leader_label='Júnior' where is_worship;
insert into public.departments(title,leader_label,vice_label,is_public)
select 'Culto no Lar','José Junior','Amanda Giocondo',true
where not exists(select 1 from public.departments where lower(title)=lower('Culto no Lar'));

alter table public.worship_playlists
  alter column youtube_url drop not null,
  add column state text not null default 'published' check(state in ('draft','published','archived')),
  add column event_id uuid references public.events on delete set null,
  add column scheduled_on date,
  add column preparation_due date,
  add column musical_key text,
  add column published_at timestamptz;
update public.worship_playlists set published_at=created_at;
alter table public.worship_playlists alter column state set default 'draft';
create index playlist_event_idx on public.worship_playlists(event_id) where event_id is not null;
alter policy read_worship_playlist on public.worship_playlists using (
  private.department_manager(department_id) or (state in ('published','archived') and published_at is not null and private.department_member(department_id))
);
alter policy add_worship_playlist on public.worship_playlists with check (
  private.worship_department(department_id) and private.department_manager(department_id)
  and (event_id is null or exists(select 1 from public.events where id=event_id))
);
alter policy edit_worship_playlist on public.worship_playlists with check (
  private.worship_department(department_id) and private.department_manager(department_id)
  and (event_id is null or exists(select 1 from public.events where id=event_id))
);

create function private.playlist_publication() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.state='published' and (tg_op='INSERT' or old.state is distinct from new.state) then
    new.published_at=now();
    insert into public.notifications(title,description,department_id,category,related_path,send_push)
    values ('Novo repertório publicado','Consulte os louvores e as orientações na Central do Louvor.',new.department_id,'Louvor','/app/louvor',true);
  end if;
  return new;
end;
$$;
revoke all on function private.playlist_publication() from public,anon,authenticated;
create trigger playlist_publication before insert or update on public.worship_playlists
for each row execute function private.playlist_publication();

create function public.duplicate_worship_playlist(source uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare original public.worship_playlists; copied uuid;
begin
  select * into original from public.worship_playlists where id=source;
  if original.id is null or not private.department_manager(original.department_id) then raise insufficient_privilege; end if;
  insert into public.worship_playlists(department_id,title,youtube_url,description,image_url,musical_key,state)
  values(original.department_id,left(original.title,110)||' (cópia)',original.youtube_url,original.description,original.image_url,original.musical_key,'draft') returning id into copied;
  insert into public.worship_playlist_songs(playlist_id,song_id,position)
  select copied,song_id,position from public.worship_playlist_songs where playlist_id=source;
  return copied;
end;
$$;
revoke all on function public.duplicate_worship_playlist(uuid) from public,anon;
grant execute on function public.duplicate_worship_playlist(uuid) to authenticated;

create table public.song_practice (
 id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references public.profiles on delete cascade,
 song_id uuid not null references public.worship_songs on delete cascade,
 state text not null check(state in ('new','practicing','practiced')),created_at timestamptz not null default now(),
 unique(user_id,song_id)
);
alter table public.song_practice enable row level security;
revoke all on public.song_practice from anon,authenticated;
grant select,delete on public.song_practice to authenticated;
grant insert(song_id,state),update(state) on public.song_practice to authenticated;
create policy own_practice_read on public.song_practice for select to authenticated using(user_id=(select auth.uid()) and (select private.approved()));
create policy own_practice_add on public.song_practice for insert to authenticated with check(user_id=(select auth.uid()) and (select private.approved()) and exists(select 1 from public.worship_songs where id=song_id));
create policy own_practice_edit on public.song_practice for update to authenticated using(user_id=(select auth.uid()) and (select private.approved())) with check(user_id=(select auth.uid()) and exists(select 1 from public.worship_songs where id=song_id));
create policy own_practice_delete on public.song_practice for delete to authenticated using(user_id=(select auth.uid()));
create index practice_song_idx on public.song_practice(song_id);

alter table public.rehearsals add column playlist_id uuid,
 add column cancelled boolean not null default false;
alter table public.rehearsals add foreign key(playlist_id,department_id) references public.worship_playlists(id,department_id);
create index rehearsal_playlist_idx on public.rehearsals(playlist_id) where playlist_id is not null;
alter table public.schedules add column event_id uuid references public.events on delete set null;
create index schedule_event_idx on public.schedules(event_id) where event_id is not null;
create function private.notify_ministry_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and to_jsonb(old)=to_jsonb(new) then return new; end if;
 if tg_table_name='rehearsals' then
   insert into public.notifications(title,description,department_id,category,related_path,send_push)
   values(case when new.cancelled then 'Ensaio cancelado' when tg_op='INSERT' then 'Novo ensaio' else 'Ensaio atualizado' end,
   'Confira os horários e as orientações na Central do Louvor.',new.department_id,'Ensaios','/app/louvor',true);
 else
   insert into public.notifications(title,description,user_id,category,related_path,send_push)
   values('Sua escala foi atualizada','Consulte a função, a data e as orientações no aplicativo.',new.user_id,'Escalas','/app/escalas',true);
 end if;
 return new;
end;
$$;
revoke all on function private.notify_ministry_change() from public,anon,authenticated;
create trigger notify_rehearsal after insert or update on public.rehearsals for each row execute function private.notify_ministry_change();
create trigger notify_schedule after insert or update on public.schedules for each row execute function private.notify_ministry_change();

alter table public.profiles add column registration_number text unique,
 add column church_office text, add column joined_on date,
 add column allow_secretary_contact boolean not null default false,
 add column share_photo_with_secretary boolean not null default false;
create function private.validate_birth_date() returns trigger language plpgsql set search_path='' as $$
begin
 if new.birth_date is not null and (tg_op='INSERT' or new.birth_date is distinct from old.birth_date)
 and new.birth_date > (now() at time zone 'America/Sao_Paulo')::date then
 raise check_violation using message='Data de nascimento não pode estar no futuro'; end if;
 return new;
end;
$$;
revoke all on function private.validate_birth_date() from public,anon,authenticated;
create trigger validate_birth_date before insert or update on public.profiles for each row execute function private.validate_birth_date();
create function private.save_birthday(birthday date, contact_allowed boolean, photo_allowed boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.profiles set birth_date=birthday,allow_secretary_contact=contact_allowed,share_photo_with_secretary=photo_allowed
 where id=(select auth.uid()) and status in ('pending','approved');
 if not found then raise insufficient_privilege; end if;
end;
$$;
create function public.save_birthday(birthday date,contact_allowed boolean,photo_allowed boolean) returns void
language sql security invoker set search_path='' as $$ select private.save_birthday(birthday,contact_allowed,photo_allowed); $$;
revoke all on function private.save_birthday(date,boolean,boolean),public.save_birthday(date,boolean,boolean) from public,anon;
grant execute on function private.save_birthday(date,boolean,boolean),public.save_birthday(date,boolean,boolean) to authenticated;
create policy secretary_consented_photo on storage.objects for select to authenticated using (
 bucket_id='church-avatars' and (select private.admin()) and exists(
 select 1 from public.profiles where avatar_path=storage.objects.name and share_photo_with_secretary)
);

create table public.birthday_gifts(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles on delete cascade,
 gift_year integer not null check(gift_year between 1900 and 9999),
 status text not null default 'pending' check(status in ('pending','prepared','delivered')),
 delivered_on date, responsible_id uuid references public.profiles on delete set null, notes text,
 created_at timestamptz not null default now(), unique(user_id,gift_year),
 check ((status='delivered')=(delivered_on is not null))
);
create index gift_responsible_idx on public.birthday_gifts(responsible_id);
alter table public.birthday_gifts enable row level security;
revoke all on public.birthday_gifts from anon,authenticated;
grant select,insert,update on public.birthday_gifts to authenticated;
create policy admin_gifts on public.birthday_gifts for all to authenticated using((select private.admin())) with check((select private.admin()));
create function private.stamp_gift() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and new.status=old.status and new.delivered_on is not distinct from old.delivered_on and new.notes is not distinct from old.notes then return new; end if;
 new.responsible_id=(select auth.uid());
 if new.status='delivered' then new.delivered_on=coalesce(new.delivered_on,(now() at time zone 'America/Sao_Paulo')::date);
 else new.delivered_on=null; end if;
 return new;
end;
$$;
revoke all on function private.stamp_gift() from public,anon,authenticated;
create trigger stamp_gift before insert or update on public.birthday_gifts for each row execute function private.stamp_gift();
create trigger audit_birthday_gifts after insert or update on public.birthday_gifts for each row execute function private.audit_admin_operation();

create table public.department_programs(
 id uuid primary key default gen_random_uuid(),department_id uuid not null references public.departments on delete cascade,
 title text not null,weekday integer not null check(weekday between 0 and 6),
 program_time time,sequence integer not null default 1,description text,is_public boolean not null default false,
 created_at timestamptz not null default now()
);
create index program_department_idx on public.department_programs(department_id);
alter table public.department_programs enable row level security;
revoke all on public.department_programs from anon,authenticated;
grant select on public.department_programs to anon,authenticated;
grant insert,update,delete on public.department_programs to authenticated;
create policy program_read on public.department_programs for select to anon,authenticated using(is_public or private.department_member(department_id) or private.department_manager(department_id));
create policy program_add on public.department_programs for insert to authenticated with check(private.department_manager(department_id));
create policy program_edit on public.department_programs for update to authenticated using(private.department_manager(department_id)) with check(private.department_manager(department_id));
create policy program_delete on public.department_programs for delete to authenticated using(private.department_manager(department_id,true));
insert into public.department_programs(department_id,title,weekday,sequence,description,is_public)
select id,'Intercessão',2,1,'Horário a confirmar.',true from public.departments where title='Intercessão';
insert into public.department_programs(department_id,title,weekday,sequence,description,is_public)
select id,'Ensaio da UFEBRAC',2,2,'Após a Intercessão. Horário a confirmar.',true from public.departments where title='UFEBRAC';
alter table public.events add column program_id uuid references public.department_programs on delete set null,
 add column program_date date;
create unique index program_occurrence_unique on public.events(program_id,program_date) where program_id is not null;
create trigger audit_department_programs after insert or update or delete on public.department_programs for each row execute function private.audit_admin_operation();


create function public.secretary_members(search_text text default '',status_filter text default '',department_filter uuid default null,office_filter text default '',page_number integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
with filtered as (
 select p.* from public.profiles p where private.admin()
 and (status_filter='' or p.status=status_filter)
 and (office_filter='' or p.church_office=office_filter)
 and (department_filter is null or exists(select 1 from public.department_members d where d.user_id=p.id and d.department_id=department_filter))
 and (search_text='' or position(lower(search_text) in lower(p.full_name))>0 or position(lower(search_text) in lower(coalesce(p.registration_number,'')))>0)
), page as (select * from filtered order by full_name,id limit 30 offset greatest(0,page_number)*30)
select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb));
$$;
revoke all on function public.secretary_members(text,text,uuid,text,integer) from public,anon;
grant execute on function public.secretary_members(text,text,uuid,text,integer) to authenticated;

create function public.secretary_birthdays(year_number integer)
returns table(id uuid,full_name text,birthday text,church_office text,phone text,avatar_path text,gift_id uuid,gift_status text,delivered_on date,responsible_name text,notes text)
language sql stable security invoker set search_path='' as $$
 select p.id,p.full_name,to_char(p.birth_date,'MM-DD'),p.church_office,
 case when p.allow_secretary_contact then p.phone end,
 case when p.share_photo_with_secretary then p.avatar_path end,
 g.id,coalesce(g.status,'pending'),g.delivered_on,r.full_name,g.notes
 from public.profiles p left join public.birthday_gifts g on g.user_id=p.id and g.gift_year=year_number
 left join public.profiles r on r.id=g.responsible_id
 where private.admin() and p.birth_date is not null and p.status='approved'
 order by to_char(p.birth_date,'MM-DD'),p.full_name;
$$;
revoke all on function public.secretary_birthdays(integer) from public,anon;
grant execute on function public.secretary_birthdays(integer) to authenticated;
create function public.secretary_metrics() returns jsonb language sql stable security invoker set search_path='' as $$
 select case when private.admin() then jsonb_build_object(
 'members',(select count(*) from public.profiles),
 'active',(select count(*) from public.profiles where status='approved'),
 'pending',(select count(*) from public.profiles where status='pending'),
 'departments',(select count(*) from public.departments),
 'leaders',(select count(distinct user_id) from public.department_members where role in ('leader','vice')),
 'birthday_today',(select count(*) from public.profiles where status='approved' and to_char(birth_date,'MM-DD')=to_char(now() at time zone 'America/Sao_Paulo','MM-DD')),
 'birthday_month',(select count(*) from public.profiles where status='approved' and extract(month from birth_date)=extract(month from now() at time zone 'America/Sao_Paulo')),
 'gifts_pending',(select count(*) from public.profiles p where status='approved' and birth_date is not null and not exists(
 select 1 from public.birthday_gifts g where g.user_id=p.id and g.gift_year=extract(year from now() at time zone 'America/Sao_Paulo') and g.status='delivered'))
 ) else '{}'::jsonb end;
$$;
revoke all on function public.secretary_metrics() from public,anon;
grant execute on function public.secretary_metrics() to authenticated;


create function private.validate_program_event() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.program_id is not null and (new.program_date is null or not exists(
   select 1 from public.department_programs p where p.id=new.program_id
   and p.department_id=new.department_id and p.weekday=extract(dow from new.program_date)
   and (not new.is_public or p.is_public)
 )) then raise check_violation using message='Verifique o departamento e a data original da programação recorrente'; end if;
 if new.program_id is null then new.program_date=null; end if;
 if new.is_public and nullif(trim(new.location),'') is not null and exists (
   select 1 from public.departments d where d.id=new.department_id and lower(d.title)='culto no lar'
 ) then raise check_violation using message='Endereços do Culto no Lar exigem um evento restrito'; end if;
 return new;
end;
$$;
revoke all on function private.validate_program_event() from public,anon,authenticated;
create trigger validate_program_event before insert or update on public.events for each row execute function private.validate_program_event();


create function private.clear_unpublished_playlist() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state<>'published' and new.state is distinct from old.state then
   update public.departments set current_playlist_id=null where current_playlist_id=new.id;
 end if;
 return new;
end;
$$;
revoke all on function private.clear_unpublished_playlist() from public,anon,authenticated;
create trigger clear_unpublished_playlist after update of state on public.worship_playlists for each row execute function private.clear_unpublished_playlist();
create function private.check_highlight_playlist() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.current_playlist_id is not null and not exists(
  select 1 from public.worship_playlists where id=new.current_playlist_id and state='published'
 ) then raise check_violation using message='Selecione um repertório publicado'; end if;
 return new;
end;
$$;
revoke all on function private.check_highlight_playlist() from public,anon,authenticated;
create trigger check_highlight_playlist before update of current_playlist_id on public.departments for each row execute function private.check_highlight_playlist();

