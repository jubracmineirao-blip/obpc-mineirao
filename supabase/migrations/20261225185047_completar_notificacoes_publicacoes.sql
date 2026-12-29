create or replace function private.announce_notification() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not new.archived then
  insert into public.notifications(title,description,department_id,send_push,published_at,announcement_id,category,related_path)
  values(coalesce(nullif(trim(new.title),''),'Novo aviso da igreja'),
   coalesce(nullif(trim(new.description),''),'Consulte a publicação no aplicativo.'),
   case when new.audience in ('public','members','administrators') then null else new.department_id end,
   new.notify_members and (new.audience is null or new.audience not in ('leaders','administrators')),new.published_at,new.id,'Avisos','/app/conteudos/announcements/'||new.id::text)
  on conflict(announcement_id) do update set title=excluded.title,description=excluded.description,department_id=excluded.department_id,
   send_push=excluded.send_push,published_at=excluded.published_at,category=excluded.category,related_path=excluded.related_path;
 else delete from public.notifications where announcement_id=new.id;
 end if;
 return new;
end; $$;

create trigger publication_song after insert or update on public.worship_songs for each row execute function private.sync_publication_notification('song_id','Louvor publicado','Louvor');
