-- Department directory photos and synchronized department program notifications.
create or replace function private.department_avatar_shared(photo_path text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare owner_id uuid;
begin
 if (select auth.uid()) is null or photo_path !~ '^[0-9a-fA-F-]{36}/' then return false; end if;
 owner_id := split_part(photo_path,'/',1)::uuid;
 return (select private.approved()) and exists(
  select 1
  from public.profiles viewer
  join public.department_members own_members on own_members.user_id=viewer.id
  join public.department_members photo_members on photo_members.department_id=own_members.department_id
  join public.profiles photo_owner on photo_owner.id=photo_members.user_id
  where viewer.id=(select auth.uid()) and viewer.status='approved'
   and photo_owner.id=owner_id and photo_owner.status='approved'
   and photo_owner.avatar_visible and photo_owner.avatar_path=photo_path
 );
end; $$;
revoke all on function private.department_avatar_shared(text) from public,anon;
grant execute on function private.department_avatar_shared(text) to authenticated;
drop policy if exists department_member_avatar_read on storage.objects;
create policy department_member_avatar_read on storage.objects for select to authenticated
using(bucket_id='church-avatars' and (select private.department_avatar_shared(name)));

create function public.department_directory_with_photos(dept uuid)
returns table(user_id uuid,full_name text,role text,avatar_path text)
language sql stable security definer set search_path='' as $$
 select m.user_id,p.full_name,m.role,
  case when p.avatar_visible then p.avatar_path else null end
 from public.department_members m join public.profiles p on p.id=m.user_id
 where m.department_id=dept and p.status='approved'
  and (select private.approved())
  and ((select private.admin()) or (select private.department_member(dept)))
 order by p.full_name;
$$;
revoke all on function public.department_directory_with_photos(uuid) from public,anon;
grant execute on function public.department_directory_with_photos(uuid) to authenticated;

alter table public.notifications add column department_program_id uuid unique
 references public.department_programs on delete cascade;

update public.social_actions set status='completed',description='A Cantata de Natal foi realizada em dezembro de 2026.'
 where title='Cantata de Natal' and month_key='2026-12-01' and source_url like '%/a%C3%A7%C3%A3o-social/dezembro';
create or replace function private.sync_department_program_notification()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  delete from public.notifications where department_program_id=old.id;
  return old;
 end if;
 if not new.is_public then
  delete from public.notifications where department_program_id=new.id;
  return new;
 end if;
 insert into public.notifications(department_program_id,title,description,department_id,send_push,published_at,category,related_path)
 values(new.id,new.title,coalesce(nullif(trim(new.description),''),'Programação publicada pelo departamento.'),
  new.department_id,true,now(),'Departamentos','/app/departamentos/'||new.department_id::text)
 on conflict(department_program_id) do update set title=excluded.title,description=excluded.description,
  department_id=excluded.department_id,send_push=excluded.send_push,published_at=excluded.published_at,
  category=excluded.category,related_path=excluded.related_path;
 return new;
end; $$;
revoke all on function private.sync_department_program_notification() from public,anon,authenticated;
create trigger department_program_notification after insert or update or delete on public.department_programs
for each row execute function private.sync_department_program_notification();
create policy visible_department_program_notification on public.notifications as restrictive for select to authenticated
using(department_program_id is null or exists(
 select 1 from public.department_programs p where p.id=department_program_id
  and p.is_public and p.department_id=notifications.department_id
));
