create function private.media_leader() returns boolean
language sql stable security definer set search_path='' as $$
 select private.approved() and exists(
 select 1 from public.department_members m join public.departments d on d.id=m.department_id
 where m.user_id=(select auth.uid()) and m.role='leader' and d.title in ('Mídia','Mídias'));
$$;
revoke all on function private.media_leader() from public,anon;
grant execute on function private.media_leader() to authenticated;
create policy media_read_songs on public.worship_songs for select to authenticated using((select private.media_leader()));
create policy media_read_videos on public.worship_videos for select to authenticated using((select private.media_leader()));
create policy media_read_playlists on public.worship_playlists for select to authenticated using((select private.media_leader()) and state in ('published','archived'));
create policy media_read_rehearsals on public.rehearsals for select to authenticated using((select private.media_leader()));
-- Membership-scoped policies remain unchanged; no write privileges are added.
notify pgrst,'reload schema';
