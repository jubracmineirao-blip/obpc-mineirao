-- Existing content, identities and preferences are preserved.
alter table public.pastors add column position integer not null default 1 check(position>0);
alter table public.church_settings add column spotify public.https_url, add column spotify_image_url public.image_reference;
update public.church_settings set spotify='https://open.spotify.com/user/31rjc4r3xbg7f4ac36h6uulwprqy' where spotify is null;
alter table public.notifications
 add column playlist_id uuid unique references public.worship_playlists on delete cascade,
 add column video_id uuid unique references public.worship_videos on delete cascade,
 add column rehearsal_id uuid unique references public.rehearsals on delete cascade,
 add column event_id uuid unique references public.events on delete cascade,
 add column song_id uuid unique references public.worship_songs on delete cascade,
 add column social_action_id uuid unique references public.social_actions on delete cascade;
-- Source visibility remains enforced by the original source-table policies.
create policy visible_notification_source on public.notifications as restrictive for select to authenticated using(
 (playlist_id is null or exists(select 1 from public.worship_playlists p where p.id=playlist_id and p.state='published' and p.published_at<=now()))
 and (video_id is null or exists(select 1 from public.worship_videos v where v.id=video_id))
 and (rehearsal_id is null or exists(select 1 from public.rehearsals r where r.id=rehearsal_id))
 and (event_id is null or exists(select 1 from public.events e where e.id=event_id))
 and (song_id is null or exists(select 1 from public.worship_songs s where s.id=song_id))
 and (social_action_id is null or exists(select 1 from public.social_actions a where a.id=social_action_id))
);
create or replace function private.sync_publication_notification() returns trigger
language plpgsql security definer set search_path='' as $$
declare source jsonb:=to_jsonb(new); key_column text:=tg_argv[0]; label text:=tg_argv[1]; category_name text:=tg_argv[2];
begin
 if tg_table_name='worship_playlists' and (source->>'state'<>'published' or source->>'published_at' is null) then
  execute format('delete from public.notifications where %I=$1',key_column) using new.id; return new;
 end if;
 if tg_op='UPDATE' and to_jsonb(old)=source then return new; end if;
 execute format('insert into public.notifications(%I,title,description,category,related_path,published_at,send_push,department_id)
 values($1,$2,$3,$4,$5,$6,$7,$8)
 on conflict(%I) do update set title=excluded.title,description=excluded.description,category=excluded.category,related_path=excluded.related_path,published_at=excluded.published_at,department_id=excluded.department_id',key_column,key_column)
 using new.id,coalesce(nullif(trim(source->>'title'),''),label),
 coalesce(nullif(trim(source->>'description'),''),label||'. Abra para consultar o conteúdo.'),
 category_name,'/app/conteudos/'||tg_table_name||'/'||new.id::text,
 coalesce((source->>'published_at')::timestamptz,(source->>'created_at')::timestamptz,now()),tg_table_name='rehearsals',case when tg_table_name='rehearsals' then (source->>'department_id')::uuid else null end;
 return new;
end; $$;
revoke all on function private.sync_publication_notification() from public,anon,authenticated;
-- Replace only generators that created duplicates without a source reference.
drop trigger notify_rehearsal on public.rehearsals;
drop trigger notification_event_changes on public.events;
create trigger publication_playlist after insert or update on public.worship_playlists for each row execute function private.sync_publication_notification('playlist_id','Playlist publicada','Louvor');
create trigger publication_video after insert or update on public.worship_videos for each row execute function private.sync_publication_notification('video_id','Vídeo publicado','Louvor');
create trigger publication_rehearsal after insert or update on public.rehearsals for each row execute function private.sync_publication_notification('rehearsal_id','Ensaio publicado','Ensaios');
create trigger publication_event after insert or update on public.events for each row execute function private.sync_publication_notification('event_id','Programação publicada','Eventos');
create trigger publication_social after insert or update on public.social_actions for each row execute function private.sync_publication_notification('social_action_id','Nova publicação da Ação Social','Ação Social');
create or replace function private.announce_notification() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.notify_members and not new.archived then
  insert into public.notifications(title,description,department_id,send_push,published_at,announcement_id,category,related_path)
  values(coalesce(nullif(trim(new.title),''),'Novo aviso da igreja'),
   coalesce(nullif(trim(new.description),''),'Consulte a publicação no aplicativo.'),
   case when new.audience in ('public','members','administrators') then null else new.department_id end,
   new.audience is null or new.audience not in ('leaders','administrators'),new.published_at,new.id,'Avisos','/app/conteudos/announcements/'||new.id::text)
  on conflict(announcement_id) do update set title=excluded.title,description=excluded.description,department_id=excluded.department_id,
   send_push=excluded.send_push,published_at=excluded.published_at,category=excluded.category,related_path=excluded.related_path;
 else delete from public.notifications where announcement_id=new.id;
 end if;
 return new;
end; $$;
update public.notifications n set description=coalesce(nullif(trim(a.description),''),'Consulte a publicação no aplicativo.'),related_path='/app/conteudos/announcements/'||a.id::text from public.announcements a where a.id=n.announcement_id;
