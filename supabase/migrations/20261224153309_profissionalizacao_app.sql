
-- Incremental: nenhum registro existente removido.
alter table public.home_banners alter column title drop not null;
alter table public.departments alter column title drop not null;
alter table public.pastors alter column title drop not null;
alter table public.social_actions alter column title drop not null;
alter table public.social_campaigns alter column title drop not null;
alter table public.gallery alter column title drop not null;
alter table public.announcements alter column title drop not null, alter column description drop not null;
alter table public.home_banners add constraint home_banner_content check (nullif(trim(title),'') is not null or nullif(trim(description),'') is not null or image_url is not null) not valid;
alter table public.departments add constraint department_content check (nullif(trim(title),'') is not null or image_url is not null) not valid;
alter table public.church_settings
 add column instagram_image_url public.image_reference,
 add column youtube_image_url public.image_reference,
 add column facebook_image_url public.image_reference,
 add column tiktok_image_url public.image_reference,
 add column whatsapp_image_url public.image_reference;
alter table public.worship_videos add column description text, add column position integer not null default 1 check(position>0);
grant insert(description,position),update(description,position) on public.worship_videos to authenticated;
create or replace function private.department_manager(dept uuid, leader_only boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select private.admin() or (private.approved() and exists(
 select 1 from public.department_members m where m.department_id=dept and m.user_id=(select auth.uid())
 and (m.role='leader' or (m.role='vice' and (not leader_only or private.worship_department(dept))))));
$$;
create table public.notification_favorites(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references public.profiles on delete cascade,
 notification_id uuid not null references public.notifications on delete cascade,
 created_at timestamptz not null default now(),
 unique(user_id,notification_id)
);
alter table public.notification_favorites enable row level security;
revoke all on public.notification_favorites from anon,authenticated;
grant select,delete on public.notification_favorites to authenticated;
grant insert(notification_id) on public.notification_favorites to authenticated;
create policy own_favorites_read on public.notification_favorites for select to authenticated using(
 user_id=(select auth.uid()) and (select private.approved()) and exists(select 1 from public.notifications n where n.id=notification_id));
create policy own_favorites_add on public.notification_favorites for insert to authenticated with check(
 user_id=(select auth.uid()) and (select private.approved()) and exists(select 1 from public.notifications n where n.id=notification_id));
create policy own_favorites_remove on public.notification_favorites for delete to authenticated using(user_id=(select auth.uid()));
create index notification_favorites_notification on public.notification_favorites(notification_id);

create or replace function public.secretary_metrics() returns jsonb language sql stable security invoker set search_path='' as $$
 select case when private.admin() then jsonb_build_object(
 'gifts_delivered',(select count(*) from public.birthday_gifts where gift_year=extract(year from now() at time zone 'America/Sao_Paulo') and status='delivered'),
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
alter domain public.image_reference drop constraint image_reference_check;
alter domain public.image_reference add constraint image_reference_check check ((value ~ '^https://[^[:space:]]+$' and length(value)<=2048) or value ~ '^obpc-media/[a-f0-9-]{36}\.(jpg|png|webp|avif)$' or value ~ '^/icons/acervo/[0-9]+-[0-9]+\.(png|jpg|webp)$');
update public.church_settings set pastors_image_url=coalesce(pastors_image_url,'/icons/acervo/0-4.jpg');
update public.departments set image_url=coalesce(image_url,'/icons/acervo/2-0.png'),leadership_image_url=coalesce(leadership_image_url,'/icons/acervo/2-1.png') where title='MENIBRAC';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/3-0.png'),leadership_image_url=coalesce(leadership_image_url,'/icons/acervo/3-1.png') where title='JUBRAC';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/4-0.png'),leadership_image_url=coalesce(leadership_image_url,'/icons/acervo/4-1.png') where title='UFEBRAC';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/5-0.png') where title='UMASBRAC';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/6-0.png') where title='Louvor';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/7-0.png'),leadership_image_url=coalesce(leadership_image_url,'/icons/acervo/7-1.png'),vice_image_url=coalesce(vice_image_url,'/icons/acervo/7-2.png') where title='Mídia';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/8-0.png'),leadership_image_url=coalesce(leadership_image_url,'/icons/acervo/8-1.png') where title='Ação Social';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/9-0.png'),leadership_image_url=coalesce(leadership_image_url,'/icons/acervo/9-1.png') where title='Tocando Para Cristo';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/10-0.png') where title='Intercessão';
update public.departments set image_url=coalesce(image_url,'/icons/acervo/11-0.png') where title='Culto no Lar';
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/janeiro' or month_key='2026-01-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Doação de sangue','Um gesto simples, uma vida salva.','2026-01-01','completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/janeiro','/icons/acervo/13-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/13-0.png'),description=coalesce(description,'Um gesto simples, uma vida salva.'),status=coalesce(status,'completed') where id=action_id; end if;
if album_id is null and dept is not null then insert into public.gallery(title,category,department_id,is_public) values ('Doação de sangue','Ação Social',dept,true) returning id into album_id; update public.social_actions set gallery_id=album_id where id=action_id; end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/13-1.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/13-1.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/13-2.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/13-2.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/13-3.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/13-3.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/13-4.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/13-4.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/13-5.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/13-5.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/13-6.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/13-6.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/13-7.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/13-7.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/13-8.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/13-8.jpg'); end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/fevereiro' or month_key='2026-02-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Orientação financeira','Tarde de orientação financeira divulgada no registro oficial de fevereiro.','2026-02-01','completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/fevereiro','/icons/acervo/14-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/14-0.png'),description=coalesce(description,'Tarde de orientação financeira divulgada no registro oficial de fevereiro.'),status=coalesce(status,'completed') where id=action_id; end if;
if album_id is null and dept is not null then insert into public.gallery(title,category,department_id,is_public) values ('Orientação financeira','Ação Social',dept,true) returning id into album_id; update public.social_actions set gallery_id=album_id where id=action_id; end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/14-1.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/14-1.png'); end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/mar%C3%A7o' or month_key='2026-03-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Campanha de arrecadação e visita à Casa dos Velhinhos','Campanha concluída, conforme divulgação oficial de março.','2026-03-01','completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/mar%C3%A7o','/icons/acervo/15-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/15-0.png'),description=coalesce(description,'Campanha concluída, conforme divulgação oficial de março.'),status=coalesce(status,'completed') where id=action_id; end if;
if album_id is null and dept is not null then insert into public.gallery(title,category,department_id,is_public) values ('Campanha de arrecadação e visita à Casa dos Velhinhos','Ação Social',dept,true) returning id into album_id; update public.social_actions set gallery_id=album_id where id=action_id; end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-1.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-1.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-2.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-2.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-3.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-3.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-4.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-4.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-5.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-5.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-6.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-6.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-7.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-7.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-8.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-8.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-9.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-9.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/15-10.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/15-10.jpg'); end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/abril' or month_key='2026-04-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Conscientização e inclusão','Ação de abril concluída, conforme divulgação oficial.','2026-04-01','completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/abril','/icons/acervo/16-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/16-0.png'),description=coalesce(description,'Ação de abril concluída, conforme divulgação oficial.'),status=coalesce(status,'completed') where id=action_id; end if;
if album_id is null and dept is not null then insert into public.gallery(title,category,department_id,is_public) values ('Conscientização e inclusão','Ação Social',dept,true) returning id into album_id; update public.social_actions set gallery_id=album_id where id=action_id; end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-1.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-1.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-2.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-2.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-3.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-3.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-4.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-4.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-5.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-5.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-6.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-6.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-7.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-7.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-8.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-8.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-9.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-9.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-10.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-10.jpg'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/16-11.jpg' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/16-11.jpg'); end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/maio' or month_key='2026-05-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Feira de profissões — alteração de programação','A publicação de maio informa a transferência da Feira de Profissões para julho.','2026-05-01','changed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/maio','/icons/acervo/17-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/17-0.png'),description=coalesce(description,'A publicação de maio informa a transferência da Feira de Profissões para julho.'),status=coalesce(status,'changed') where id=action_id; end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/junho' or month_key='2026-06-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Agasalho e sopa','Registros da preparação e distribuição de sopa e agasalhos.','2026-06-01','completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/junho','/icons/acervo/18-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/18-0.png'),description=coalesce(description,'Registros da preparação e distribuição de sopa e agasalhos.'),status=coalesce(status,'completed') where id=action_id; end if;
if album_id is null and dept is not null then insert into public.gallery(title,category,department_id,is_public) values ('Agasalho e sopa','Ação Social',dept,true) returning id into album_id; update public.social_actions set gallery_id=album_id where id=action_id; end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-1.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-1.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-2.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-2.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-3.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-3.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-4.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-4.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-5.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-5.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-6.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-6.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-7.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-7.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-8.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-8.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-9.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-9.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-10.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-10.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/18-11.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/18-11.png'); end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/julho' or month_key='2026-07-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Feira de profissões','Ação de julho concluída, conforme divulgação oficial.','2026-07-01','completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/julho','/icons/acervo/19-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/19-0.png'),description=coalesce(description,'Ação de julho concluída, conforme divulgação oficial.'),status=coalesce(status,'completed') where id=action_id; end if;
if album_id is null and dept is not null then insert into public.gallery(title,category,department_id,is_public) values ('Feira de profissões','Ação Social',dept,true) returning id into album_id; update public.social_actions set gallery_id=album_id where id=action_id; end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-1.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-1.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-2.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-2.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-3.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-3.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-4.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-4.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-5.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-5.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-6.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-6.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-7.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-7.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-8.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-8.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-9.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-9.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-10.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-10.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-11.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-11.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-12.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-12.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-13.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-13.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-14.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-14.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-15.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-15.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-16.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-16.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-17.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-17.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-18.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-18.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-19.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-19.png'); end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/19-20.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/19-20.png'); end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/agosto' or month_key='2026-08-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Arrecadação de alimentos para a Acridas','Campanha anunciada com arrecadação até 20/08 e visita prevista para o quarto sábado de agosto. O material consultado não confirma a realização.','2026-08-01','planned','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/agosto','/icons/acervo/20-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/20-0.png'),description=coalesce(description,'Campanha anunciada com arrecadação até 20/08 e visita prevista para o quarto sábado de agosto. O material consultado não confirma a realização.'),status=coalesce(status,'planned') where id=action_id; end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/setembro' or month_key='2026-09-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Setembro — ação não realizada','A publicação oficial informa que não houve ação social neste mês.','2026-09-01','not_completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/setembro','/icons/acervo/21-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/21-0.png'),description=coalesce(description,'A publicação oficial informa que não houve ação social neste mês.'),status=coalesce(status,'not_completed') where id=action_id; end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/outubro' or month_key='2026-10-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Outubro — ação não realizada','A publicação oficial informa que não houve ação social neste mês.','2026-10-01','not_completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/outubro','/icons/acervo/22-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/22-0.png'),description=coalesce(description,'A publicação oficial informa que não houve ação social neste mês.'),status=coalesce(status,'not_completed') where id=action_id; end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/novembro' or month_key='2026-11-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Novembro — ação não realizada','A publicação oficial informa que não houve ação social neste mês.','2026-11-01','not_completed','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/novembro','/icons/acervo/23-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/23-0.png'),description=coalesce(description,'A publicação oficial informa que não houve ação social neste mês.'),status=coalesce(status,'not_completed') where id=action_id; end if;
end $import$;
do $import$ declare action_id uuid; album_id uuid; dept uuid; begin
select id into dept from public.departments where is_social limit 1;
select id,gallery_id into action_id,album_id from public.social_actions where source_url='https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/dezembro' or month_key='2026-12-01'::date order by created_at limit 1;
if action_id is null then insert into public.social_actions(title,description,month_key,status,source_url,image_url) values ('Cantata de Natal','Programação de dezembro divulgada no site. O material consultado não confirma a realização.','2026-12-01','planned','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/dezembro','/icons/acervo/24-0.png') returning id into action_id; else update public.social_actions set image_url=coalesce(image_url,'/icons/acervo/24-0.png'),description=coalesce(description,'Programação de dezembro divulgada no site. O material consultado não confirma a realização.'),status=coalesce(status,'planned') where id=action_id; end if;
if album_id is null and dept is not null then insert into public.gallery(title,category,department_id,is_public) values ('Cantata de Natal','Ação Social',dept,true) returning id into album_id; update public.social_actions set gallery_id=album_id where id=action_id; end if;
if album_id is not null then insert into public.gallery_photos(gallery_id,image_url) select album_id,'/icons/acervo/24-1.png' where not exists(select 1 from public.gallery_photos p where p.gallery_id=album_id and p.image_url='/icons/acervo/24-1.png'); end if;
end $import$;
