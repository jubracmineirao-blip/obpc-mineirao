create table public.home_reminders (
 id uuid primary key default gen_random_uuid(), title text not null check(length(trim(title))>0),
 description text, event_date date not null, visible boolean not null default true, created_at timestamptz not null default now()
);
alter table public.home_reminders enable row level security;
grant select on public.home_reminders to anon,authenticated;
grant insert,update,delete on public.home_reminders to authenticated;
create policy reminders_read on public.home_reminders for select to anon,authenticated using(visible or (select private.admin()));
create policy reminders_admin on public.home_reminders for all to authenticated using((select private.admin())) with check((select private.admin()));
create trigger audit_home_reminders after insert or update or delete on public.home_reminders for each row execute function private.audit_admin_operation();
alter table public.departments add column leadership_image_url text;
grant update(leadership_image_url) on public.departments to authenticated;
alter table public.church_settings add column pastors_image_url text;
grant update(pastors_image_url) on public.church_settings to authenticated;
alter table public.social_actions add column status text check(status in ('planned','completed','not_completed','changed','cancelled'));
grant update(status) on public.social_actions to authenticated;
alter table public.institutional_pix add column merchant_city text, add column suggested_amounts text default '20,50,100', add column contribution_description text;
grant update(merchant_city,suggested_amounts,contribution_description) on public.institutional_pix to authenticated;
-- Newly introduced fields must be writable under the existing RLS policies.
grant insert(state,event_id,scheduled_on,preparation_due,musical_key),update(state,event_id,scheduled_on,preparation_due,musical_key) on public.worship_playlists to authenticated;
grant insert(playlist_id,cancelled),update(playlist_id,cancelled) on public.rehearsals to authenticated;
grant insert(event_id),update(event_id) on public.schedules to authenticated;
grant insert(program_id,program_date),update(program_id,program_date) on public.events to authenticated;
grant update(registration_number,church_office,joined_on) on public.profiles to authenticated;
notify pgrst,'reload schema';

