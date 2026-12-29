create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create domain public.https_url as text
  check (value ~ '^https://[^[:space:]]+$' and length(value) <= 2048);

create domain public.image_reference as text
  check ((value ~ '^https://[^[:space:]]+$' and length(value) <= 2048)
    or value ~ '^obpc-media/[a-f0-9-]{36}\.(jpg|png|webp|avif)$');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null check (length(trim(full_name)) between 3 and 140),
  phone text not null check (length(regexp_replace(phone, '[^0-9]', '', 'g')) between 10 and 15 and length(phone) <= 22 and phone ~ '^[+0-9 ()-]+$'),
  birth_date date check (birth_date >= date '1900-01-01' and birth_date <= current_date),
  email text not null check (length(email) <= 254),
  status text not null default 'pending' check (status in ('pending','approved','rejected','blocked')),
  role text not null default 'member' check (role in ('admin','member')),
  prayer_access boolean not null default false,
  created_at timestamptz not null default now()
);

create function private.register_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_anonymous then return new; end if;
  if new.email is null then raise exception 'E-mail obrigatório'; end if;
  -- Convites criados no painel do Supabase podem omitir metadados.
  if new.invited_at is not null and not (new.raw_user_meta_data ? 'full_name') then return new; end if;
  insert into public.profiles(id, full_name, phone, birth_date, email)
  values (new.id, trim(new.raw_user_meta_data->>'full_name'), trim(new.raw_user_meta_data->>'phone'),
    nullif(new.raw_user_meta_data->>'birth_date','')::date, new.email);
  return new;
end;
$$;
revoke all on function private.register_profile() from public, anon, authenticated;
create trigger obpc_register_profile after insert on auth.users for each row execute function private.register_profile();

create function private.sync_profile_email() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_profile_email() from public, anon, authenticated;
create trigger obpc_sync_profile_email after update of email on auth.users for each row execute function private.sync_profile_email();

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  title text not null unique check (length(trim(title)) between 2 and 140),
  description text, image_url public.image_reference, source_url public.https_url,
  leader_label text, vice_label text, is_public boolean not null default true,
  is_worship boolean not null default false, created_at timestamptz not null default now()
);
create unique index departments_one_worship on public.departments(is_worship) where is_worship;

create table public.department_members (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null default 'member' check (role in ('member','leader','vice')),
  created_at timestamptz not null default now(),
  unique (department_id,user_id)
);
create unique index department_one_leader_or_vice on public.department_members(department_id,role) where role in ('leader','vice');
create index department_members_user on public.department_members(user_id,department_id);

create table public.church_settings (
  id uuid primary key default gen_random_uuid(), singleton boolean not null unique default true check (singleton),
  name text not null, welcome text, history text, mission text, vision text, address text, maps_url public.https_url,
  phone text, whatsapp public.https_url, social_whatsapp public.https_url, instagram public.https_url,
  youtube public.https_url, facebook public.https_url, tiktok public.https_url,
  logo_url public.image_reference, banner_url public.image_reference, social_description text,
  created_at timestamptz not null default now()
);

create table public.service_times (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 0 and 6), service_time time not null, title text not null,
  unique (weekday, service_time),
  created_at timestamptz not null default now()
);

create table public.pastors (
  id uuid primary key default gen_random_uuid(),
  name text not null, title text not null, description text, image_url public.image_reference,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null, category text not null check (category in ('Cultos','Congressos','Campanhas','Reuniões','Eventos especiais','Departamentos','Ensaios','Ações sociais')),
  starts_at timestamptz not null, location text, description text, image_url public.image_reference, registration_url public.https_url,
  department_id uuid references public.departments on delete restrict, is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null, description text not null, image_url public.image_reference, published_at timestamptz not null default now(),
  author_label text, category text not null check (category in ('Geral','Pastores','Louvor','Departamentos','Ação Social','Eventos')),
  department_id uuid references public.departments on delete restrict, is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.worship_songs (
  id uuid primary key default gen_random_uuid(),
  title text not null, artist text, image_url public.image_reference, youtube_url public.https_url, spotify_url public.https_url, description text,
  status text not null default 'Novo' check (status in ('Novo','Em preparação','Em ensaio','Pronto para o culto','Arquivado')),
  department_id uuid not null references public.departments on delete restrict,
  created_at timestamptz not null default now()
);

create table public.rehearsals (
  id uuid primary key default gen_random_uuid(),
  title text not null, starts_at timestamptz not null, location text not null, description text, responsible text,
  department_id uuid not null references public.departments on delete restrict,
  created_at timestamptz not null default now()
);

create table public.worship_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null, youtube_url public.https_url not null,
  category text not null check (category in ('Vídeo oficial','Vídeo de ensaio')),
  department_id uuid not null references public.departments on delete restrict,
  created_at timestamptz not null default now()
);

create table public.social_actions (
  id uuid primary key default gen_random_uuid(),
  title text not null, action_date date, month_key date, description text, image_url public.image_reference, location text, results text,
  source_url public.https_url, check (action_date is not null or month_key is not null),
  created_at timestamptz not null default now()
);

create table public.social_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null, objective text not null, description text, image_url public.image_reference, items text, deadline date, details text,
  created_at timestamptz not null default now()
);

create table public.donation_options (
  id uuid primary key default gen_random_uuid(),
  destination text not null unique check (destination in ('Ação Social','Ofertas da igreja')), recipient text,
  description text, pix_key text, qr_url public.image_reference,
  created_at timestamptz not null default now()
);

create table public.streams (
  id uuid primary key default gen_random_uuid(),
  title text not null, starts_at timestamptz, description text, youtube_url public.https_url not null, visible boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.verses (
  id uuid primary key default gen_random_uuid(),
  verse_date date not null unique, body text not null, reference text not null,
  created_at timestamptz not null default now()
);

create table public.gallery (
  id uuid primary key default gen_random_uuid(),
  title text not null, album_date date, description text, image_url public.image_reference,
  category text not null check (category in ('Cultos','Congressos','Eventos','Ação Social','Departamentos','Momentos especiais')),
  department_id uuid references public.departments on delete restrict, is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  gallery_id uuid not null references public.gallery on delete cascade, image_url public.image_reference not null, caption text,
  created_at timestamptz not null default now()
);

create table public.prayer_requests (
  id uuid primary key default gen_random_uuid(),
  name text, body text not null check (length(trim(body)) between 5 and 3000), anonymous boolean not null default true,
  reviewed boolean not null default false, check (not anonymous or name is null), check (name is null or length(name) <= 140),
  created_at timestamptz not null default now()
);

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments on delete restrict, user_id uuid not null references public.profiles on delete cascade, assignment text not null,
  starts_at timestamptz not null, description text,
  foreign key (department_id, user_id) references public.department_members(department_id,user_id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null, description text not null, department_id uuid references public.departments on delete cascade,
  user_id uuid references public.profiles on delete cascade, send_push boolean not null default false,
  check (department_id is null or user_id is null),
  created_at timestamptz not null default now()
);

create table public.rehearsal_songs (
  id uuid primary key default gen_random_uuid(),
  rehearsal_id uuid not null references public.rehearsals on delete cascade,
  song_id uuid not null references public.worship_songs on delete restrict,
  position integer not null default 1 check (position > 0),
  created_at timestamptz not null default now(),
  unique (rehearsal_id,song_id),
  unique (rehearsal_id,position)
);
create index rehearsal_songs_song on public.rehearsal_songs(song_id);

create table public.notification_reads (
  notification_id uuid not null references public.notifications on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);
create index notification_reads_user on public.notification_reads(user_id);

create function private.approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = (select auth.uid()) and p.status = 'approved' and u.email_confirmed_at is not null);
$$;
create function private.admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.approved() and exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;
create function private.department_member(dept uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.approved() and exists (select 1 from public.department_members where department_id = dept and user_id = (select auth.uid()));
$$;
create function private.department_manager(dept uuid, leader_only boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.admin() or (private.approved() and exists
    (select 1 from public.department_members where department_id = dept and user_id = (select auth.uid())
    and (role = 'leader' or (role = 'vice' and not leader_only))));
$$;
create function private.prayer_reader() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.approved() and exists (select 1 from public.profiles where id = (select auth.uid()) and (role = 'admin' or prayer_access));
$$;
create function private.worship_department(dept uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.departments where id = dept and is_worship);
$$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.approved(), private.admin(), private.department_member(uuid),
  private.department_manager(uuid,boolean), private.prayer_reader(), private.worship_department(uuid)
  to anon, authenticated;

create function public.department_directory(dept uuid)
returns table (user_id uuid, full_name text, role text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.full_name, m.role
  from public.department_members m join public.profiles p on p.id = m.user_id
  where m.department_id = dept and p.status = 'approved'
    and (private.admin() or private.department_member(dept))
  order by p.full_name;
$$;
revoke all on function public.department_directory(uuid) from public, anon, authenticated;
grant execute on function public.department_directory(uuid) to authenticated;

alter table public.church_settings enable row level security;
revoke all on public.church_settings from anon, authenticated;
alter table public.service_times enable row level security;
revoke all on public.service_times from anon, authenticated;
alter table public.pastors enable row level security;
revoke all on public.pastors from anon, authenticated;
alter table public.social_actions enable row level security;
revoke all on public.social_actions from anon, authenticated;
alter table public.social_campaigns enable row level security;
revoke all on public.social_campaigns from anon, authenticated;
alter table public.donation_options enable row level security;
revoke all on public.donation_options from anon, authenticated;
alter table public.verses enable row level security;
revoke all on public.verses from anon, authenticated;
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
alter table public.gallery enable row level security;
revoke all on public.gallery from anon, authenticated;
alter table public.worship_songs enable row level security;
revoke all on public.worship_songs from anon, authenticated;
alter table public.worship_videos enable row level security;
revoke all on public.worship_videos from anon, authenticated;
alter table public.rehearsals enable row level security;
revoke all on public.rehearsals from anon, authenticated;
alter table public.schedules enable row level security;
revoke all on public.schedules from anon, authenticated;
alter table public.gallery_photos enable row level security;
revoke all on public.gallery_photos from anon, authenticated;
alter table public.rehearsal_songs enable row level security;
revoke all on public.rehearsal_songs from anon, authenticated;
alter table public.departments enable row level security;
revoke all on public.departments from anon, authenticated;
alter table public.department_members enable row level security;
revoke all on public.department_members from anon, authenticated;
alter table public.streams enable row level security;
revoke all on public.streams from anon, authenticated;
alter table public.prayer_requests enable row level security;
revoke all on public.prayer_requests from anon, authenticated;
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
alter table public.notification_reads enable row level security;
revoke all on public.notification_reads from anon, authenticated;

grant select on public.church_settings to anon;
grant select, insert, update, delete on public.church_settings to authenticated;
create policy read_public on public.church_settings for select to anon, authenticated using (true);
create policy manage_admin on public.church_settings for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.service_times to anon;
grant select, insert, update, delete on public.service_times to authenticated;
create policy read_public on public.service_times for select to anon, authenticated using (true);
create policy manage_admin on public.service_times for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.pastors to anon;
grant select, insert, update, delete on public.pastors to authenticated;
create policy read_public on public.pastors for select to anon, authenticated using (true);
create policy manage_admin on public.pastors for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.social_actions to anon;
grant select, insert, update, delete on public.social_actions to authenticated;
create policy read_public on public.social_actions for select to anon, authenticated using (true);
create policy manage_admin on public.social_actions for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.social_campaigns to anon;
grant select, insert, update, delete on public.social_campaigns to authenticated;
create policy read_public on public.social_campaigns for select to anon, authenticated using (true);
create policy manage_admin on public.social_campaigns for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.donation_options to anon;
grant select, insert, update, delete on public.donation_options to authenticated;
create policy read_public on public.donation_options for select to anon, authenticated using (true);
create policy manage_admin on public.donation_options for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.verses to anon;
grant select, insert, update, delete on public.verses to authenticated;
create policy read_public on public.verses for select to anon, authenticated using (true);
create policy manage_admin on public.verses for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.profiles to authenticated;
grant update(full_name,phone,birth_date,status,role,prayer_access) on public.profiles to authenticated;
create policy read_profile on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.admin()));
create policy manage_other_profile on public.profiles for update to authenticated
  using ((select private.admin()) and id <> (select auth.uid()))
  with check ((select private.admin()) and id <> (select auth.uid()));

grant select on public.departments to anon;
grant select, insert, update, delete on public.departments to authenticated;
create policy read_department on public.departments for select to anon, authenticated
  using (is_public or (select private.admin()) or private.department_member(id));
create policy manage_admin on public.departments for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select, insert, update, delete on public.department_members to authenticated;
create policy read_memberships on public.department_members for select to authenticated
  using ((select private.admin()) or (user_id = (select auth.uid()) and (select private.approved())));
create policy manage_admin on public.department_members for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.streams to anon;
grant select, insert, update, delete on public.streams to authenticated;
create policy read_stream on public.streams for select to anon, authenticated using (visible or (select private.admin()));
create policy manage_admin on public.streams for all to authenticated using ((select private.admin())) with check ((select private.admin()));

grant select on public.events to anon;
grant select, insert, update, delete on public.events to authenticated;
create policy read_content on public.events for select to anon, authenticated using (
  ((is_public or ((select private.approved()) and (department_id is null or private.department_member(department_id)))))
  or private.department_manager(department_id)
);
create policy add_content on public.events for insert to authenticated with check (private.department_manager(department_id));
create policy update_content on public.events for update to authenticated using (private.department_manager(department_id)) with check (private.department_manager(department_id));
create policy delete_content on public.events for delete to authenticated using (private.department_manager(department_id, true));
create index events_department on public.events(department_id);

grant select on public.announcements to anon;
grant select, insert, update, delete on public.announcements to authenticated;
create policy read_content on public.announcements for select to anon, authenticated using (
  (published_at <= now() and (is_public or ((select private.approved()) and (department_id is null or private.department_member(department_id)))))
  or private.department_manager(department_id)
);
create policy add_content on public.announcements for insert to authenticated with check (private.department_manager(department_id));
create policy update_content on public.announcements for update to authenticated using (private.department_manager(department_id)) with check (private.department_manager(department_id));
create policy delete_content on public.announcements for delete to authenticated using (private.department_manager(department_id, true));
create index announcements_department on public.announcements(department_id);

grant select on public.gallery to anon;
grant select, insert, update, delete on public.gallery to authenticated;
create policy read_content on public.gallery for select to anon, authenticated using (
  ((is_public or ((select private.approved()) and (department_id is null or private.department_member(department_id)))))
  or private.department_manager(department_id)
);
create policy add_content on public.gallery for insert to authenticated with check (private.department_manager(department_id));
create policy update_content on public.gallery for update to authenticated using (private.department_manager(department_id)) with check (private.department_manager(department_id));
create policy delete_content on public.gallery for delete to authenticated using (private.department_manager(department_id, true));
create index gallery_department on public.gallery(department_id);

grant select, insert, update, delete on public.worship_songs to authenticated;
create policy read_content on public.worship_songs for select to authenticated using (private.department_member(department_id) or private.department_manager(department_id));
create policy add_content on public.worship_songs for insert to authenticated with check (private.department_manager(department_id) and private.worship_department(department_id));
create policy update_content on public.worship_songs for update to authenticated using (private.department_manager(department_id)) with check (private.department_manager(department_id) and private.worship_department(department_id));
create policy delete_content on public.worship_songs for delete to authenticated using (private.department_manager(department_id, true));
create index worship_songs_department on public.worship_songs(department_id);

grant select, insert, update, delete on public.worship_videos to authenticated;
create policy read_content on public.worship_videos for select to authenticated using (private.department_member(department_id) or private.department_manager(department_id));
create policy add_content on public.worship_videos for insert to authenticated with check (private.department_manager(department_id) and private.worship_department(department_id));
create policy update_content on public.worship_videos for update to authenticated using (private.department_manager(department_id)) with check (private.department_manager(department_id) and private.worship_department(department_id));
create policy delete_content on public.worship_videos for delete to authenticated using (private.department_manager(department_id, true));
create index worship_videos_department on public.worship_videos(department_id);

grant select, insert, update, delete on public.rehearsals to authenticated;
create policy read_content on public.rehearsals for select to authenticated using (private.department_member(department_id) or private.department_manager(department_id));
create policy add_content on public.rehearsals for insert to authenticated with check (private.department_manager(department_id) and private.worship_department(department_id));
create policy update_content on public.rehearsals for update to authenticated using (private.department_manager(department_id)) with check (private.department_manager(department_id) and private.worship_department(department_id));
create policy delete_content on public.rehearsals for delete to authenticated using (private.department_manager(department_id, true));
create index rehearsals_department on public.rehearsals(department_id);

grant select, insert, update, delete on public.schedules to authenticated;
create policy read_content on public.schedules for select to authenticated using ((user_id = (select auth.uid()) and private.department_member(department_id)) or private.department_manager(department_id));
create policy add_content on public.schedules for insert to authenticated with check (private.department_manager(department_id));
create policy update_content on public.schedules for update to authenticated using (private.department_manager(department_id)) with check (private.department_manager(department_id));
create policy delete_content on public.schedules for delete to authenticated using (private.department_manager(department_id, true));
create index schedules_department on public.schedules(department_id);

create index profiles_status on public.profiles(status);
create index events_start on public.events(starts_at);
create index announcements_published on public.announcements(published_at desc);
create index schedules_user_start on public.schedules(user_id, starts_at);
create index notifications_user on public.notifications(user_id);
create index notifications_department on public.notifications(department_id);
create index gallery_photos_album on public.gallery_photos(gallery_id);

grant select on public.gallery_photos to anon, authenticated;
grant insert, update, delete on public.gallery_photos to authenticated;
create policy read_photos on public.gallery_photos for select to anon, authenticated
  using (exists (select 1 from public.gallery g where g.id = gallery_id));
create policy add_photo on public.gallery_photos for insert to authenticated
  with check (exists (select 1 from public.gallery g where g.id = gallery_id and private.department_manager(g.department_id)));
create policy edit_photo on public.gallery_photos for update to authenticated
  using (exists (select 1 from public.gallery g where g.id = gallery_id and private.department_manager(g.department_id)))
  with check (exists (select 1 from public.gallery g where g.id = gallery_id and private.department_manager(g.department_id)));
create policy delete_photo on public.gallery_photos for delete to authenticated
  using (exists (select 1 from public.gallery g where g.id = gallery_id and private.department_manager(g.department_id, true)));

grant select, insert, update, delete on public.rehearsal_songs to authenticated;
create policy read_setlist on public.rehearsal_songs for select to authenticated
  using (exists (select 1 from public.rehearsals r where r.id = rehearsal_id));
create policy add_to_setlist on public.rehearsal_songs for insert to authenticated with check (exists (
  select 1 from public.rehearsals r join public.worship_songs s on s.department_id = r.department_id
  where r.id = rehearsal_id and s.id = song_id and private.department_manager(r.department_id)
));
create policy edit_setlist on public.rehearsal_songs for update to authenticated
  using (exists (select 1 from public.rehearsals r where r.id = rehearsal_id and private.department_manager(r.department_id)))
  with check (exists (
    select 1 from public.rehearsals r join public.worship_songs s on s.department_id = r.department_id
    where r.id = rehearsal_id and s.id = song_id and private.department_manager(r.department_id)
  ));
create policy remove_from_setlist on public.rehearsal_songs for delete to authenticated
  using (exists (select 1 from public.rehearsals r where r.id = rehearsal_id and private.department_manager(r.department_id, true)));

grant insert(name,body,anonymous) on public.prayer_requests to authenticated;
grant select, update(reviewed) on public.prayer_requests to authenticated;
grant delete on public.prayer_requests to authenticated;
create policy submit_prayer on public.prayer_requests for insert to authenticated with check ((select private.approved()));
create policy read_prayers on public.prayer_requests for select to authenticated using ((select private.prayer_reader()));
create policy review_prayers on public.prayer_requests for update to authenticated using ((select private.prayer_reader())) with check ((select private.prayer_reader()));
create policy delete_prayers on public.prayer_requests for delete to authenticated using ((select private.admin()));

grant select, insert, update, delete on public.notifications to authenticated;
create policy read_notification on public.notifications for select to authenticated using (
  (select private.admin()) or ((select private.approved()) and
    ((user_id is null and department_id is null)
      or user_id = (select auth.uid()) or private.department_member(department_id)))
);
create policy manage_admin on public.notifications for all to authenticated using ((select private.admin())) with check ((select private.admin()));
grant select, insert on public.notification_reads to authenticated;
create policy read_own_receipts on public.notification_reads for select to authenticated
  using ((select private.approved()) and user_id = (select auth.uid()));
create policy record_own_receipt on public.notification_reads for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.notifications n where n.id = notification_id));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('church-images','church-images',true,5242880,array['image/jpeg','image/png','image/webp','image/avif']);
create policy admin_read_church_images on storage.objects for select to authenticated
  using (bucket_id = 'church-images' and (select private.admin()));
create policy admin_upload_church_images on storage.objects for insert to authenticated
  with check (bucket_id = 'church-images' and (select private.admin()));
create policy admin_remove_church_images on storage.objects for delete to authenticated
  using (bucket_id = 'church-images' and (select private.admin()));
