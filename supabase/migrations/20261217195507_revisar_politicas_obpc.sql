alter function public.department_directory(uuid) set schema private;

create function public.department_directory(dept uuid)
returns table (user_id uuid, full_name text, role text)
language sql stable security invoker set search_path = '' as $$
  select * from private.department_directory(dept);
$$;
revoke all on function public.department_directory(uuid) from public, anon, authenticated;
grant execute on function public.department_directory(uuid) to authenticated;

create index schedules_department_user on public.schedules(department_id, user_id);
drop index public.schedules_department;

create policy deny_browser_push_deliveries on private.push_deliveries
  for all to anon, authenticated using (false) with check (false);

drop policy manage_admin on public.church_settings;
create policy insert_admin on public.church_settings for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.church_settings for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.church_settings for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.service_times;
create policy insert_admin on public.service_times for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.service_times for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.service_times for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.pastors;
create policy insert_admin on public.pastors for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.pastors for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.pastors for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.social_actions;
create policy insert_admin on public.social_actions for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.social_actions for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.social_actions for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.social_campaigns;
create policy insert_admin on public.social_campaigns for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.social_campaigns for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.social_campaigns for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.donation_options;
create policy insert_admin on public.donation_options for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.donation_options for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.donation_options for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.verses;
create policy insert_admin on public.verses for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.verses for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.verses for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.departments;
create policy insert_admin on public.departments for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.departments for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.departments for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.department_members;
create policy insert_admin on public.department_members for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.department_members for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.department_members for delete to authenticated using ((select private.admin()));

drop policy manage_admin on public.streams;
create policy insert_admin on public.streams for insert to authenticated with check ((select private.admin()));
create policy update_admin on public.streams for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_admin on public.streams for delete to authenticated using ((select private.admin()));
