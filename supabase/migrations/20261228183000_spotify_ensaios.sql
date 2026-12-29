-- Add optional Spotify references without modifying existing rehearsal records.
alter table public.worship_playlists
  add column if not exists spotify_url text;

alter table public.worship_videos
  add column if not exists spotify_url text;

alter table public.worship_playlists
  drop constraint if exists worship_playlists_spotify_url_check;
alter table public.worship_playlists
  add constraint worship_playlists_spotify_url_check
  check (spotify_url is null or spotify_url ~ '^https://open[.]spotify[.]com/(intl-[a-z]{2}(-[a-z]{2})?/)?(track|playlist|album)/[A-Za-z0-9]{22}([?].*)?$') not valid;
alter table public.worship_playlists
  validate constraint worship_playlists_spotify_url_check;

alter table public.worship_videos
  drop constraint if exists worship_videos_spotify_url_check;
alter table public.worship_videos
  add constraint worship_videos_spotify_url_check
  check (spotify_url is null or spotify_url ~ '^https://open[.]spotify[.]com/(intl-[a-z]{2}(-[a-z]{2})?/)?(track|playlist|album)/[A-Za-z0-9]{22}([?].*)?$') not valid;
alter table public.worship_videos
  validate constraint worship_videos_spotify_url_check;

create or replace function private.publish_worship_link(
  target uuid, youtube_link text, guidance text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  previous uuid;
  published uuid;
  instructions text := nullif(trim(guidance),'');
begin
  if not private.department_manager(target) or not private.worship_department(target) then
    raise insufficient_privilege;
  end if;
  if youtube_link is null or youtube_link !~ '^https://www\.youtube\.com/playlist\?list=[A-Za-z0-9_-]{10,150}$'
     or length(instructions)>2000 then
    raise invalid_parameter_value;
  end if;

  select current_playlist_id into previous from public.departments where id=target for update;
  if exists(select 1 from public.worship_playlists where id=previous and youtube_url=youtube_link
      and description is not distinct from instructions) then return previous; end if;

  if exists(select 1 from pg_catalog.pg_attribute
      where attrelid='public.worship_playlists'::regclass and attname='state' and not attisdropped) then
    execute 'insert into public.worship_playlists(department_id,title,youtube_url,description,state)
      values ($1,$2,$3,$4,''published'') returning id'
      into published using target,'Playlist do Louvor',youtube_link,instructions;
  else
    insert into public.worship_playlists(department_id,title,youtube_url,description)
    values (target,'Playlist do Louvor',youtube_link,instructions) returning id into published;
  end if;

  update public.departments set current_playlist_id=published where id=target;
  return published;
end;
$$;

-- Four-argument overload allows the existing three-argument API to keep working.
create function private.publish_worship_link(
  target uuid, youtube_link text, spotify_link text, guidance text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  previous uuid;
  published uuid;
  instructions text := nullif(trim(guidance),'');
begin
  if not private.department_manager(target) or not private.worship_department(target) then
    raise insufficient_privilege;
  end if;
  if (youtube_link is null and spotify_link is null)
     or (youtube_link is not null and youtube_link !~ '^https://www\.youtube\.com/playlist\?list=[A-Za-z0-9_-]{10,150}$')
     or (spotify_link is not null and spotify_link !~ '^https://open[.]spotify[.]com/(intl-[a-z]{2}(-[a-z]{2})?/)?playlist/[A-Za-z0-9]{22}$')
     or length(instructions)>2000 then
    raise invalid_parameter_value;
  end if;

  select current_playlist_id into previous from public.departments where id=target for update;
  if exists(select 1 from public.worship_playlists where id=previous
      and youtube_url is not distinct from youtube_link
      and spotify_url is not distinct from spotify_link
      and description is not distinct from instructions) then return previous; end if;

  if exists(select 1 from pg_catalog.pg_attribute
      where attrelid='public.worship_playlists'::regclass and attname='state' and not attisdropped) then
    execute 'insert into public.worship_playlists(department_id,title,youtube_url,spotify_url,description,state)
      values ($1,$2,$3,$4,$5,''published'') returning id'
      into published using target,'Playlist do Louvor',youtube_link,spotify_link,instructions;
  else
    insert into public.worship_playlists(department_id,title,youtube_url,spotify_url,description)
    values (target,'Playlist do Louvor',youtube_link,spotify_link,instructions) returning id into published;
  end if;

  update public.departments set current_playlist_id=published where id=target;
  return published;
end;
$$;

create function public.publish_worship_link(
  target uuid, youtube_link text, spotify_link text, guidance text
)
returns uuid language sql security invoker set search_path = '' as $$
  select private.publish_worship_link(target,youtube_link,spotify_link,guidance);
$$;

revoke all on function private.publish_worship_link(uuid,text,text,text),
  public.publish_worship_link(uuid,text,text,text) from public,anon;
grant execute on function private.publish_worship_link(uuid,text,text,text),
  public.publish_worship_link(uuid,text,text,text) to authenticated;
