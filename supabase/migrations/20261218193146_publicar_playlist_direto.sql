create function private.publish_worship_link(target uuid, youtube_link text, guidance text)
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

  -- Older databases publish by default and do not have a state column.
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

create function public.publish_worship_link(target uuid,youtube_link text,guidance text default null)
returns uuid language sql security invoker set search_path = '' as $$
  select private.publish_worship_link(target,youtube_link,guidance);
$$;
revoke all on function private.publish_worship_link(uuid,text,text),public.publish_worship_link(uuid,text,text) from public,anon;
grant execute on function private.publish_worship_link(uuid,text,text),public.publish_worship_link(uuid,text,text) to authenticated;
