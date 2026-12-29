alter table public.church_settings
  add column terms_url public.https_url,
  add column privacy_url public.https_url,
  add column policy_version text,
  add constraint church_policy_configuration check (
    num_nonnulls(terms_url, privacy_url, policy_version) in (0, 3)
    and (policy_version is null or length(trim(policy_version)) between 1 and 60)
  );

alter table public.profiles
  alter column phone drop not null,
  add column gender text check (gender in ('male','female','other','undisclosed')),
  add column avatar_path text check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|avif)$'),
  add column policy_version text,
  add column accepted_at timestamptz;
create or replace function private.register_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  configured_version text;
  accepted_version text;
begin
  if new.is_anonymous then return new; end if;
  if new.email is null then raise exception 'E-mail obrigatório'; end if;
  if new.invited_at is not null and not (new.raw_user_meta_data ? 'full_name') then return new; end if;
  select s.policy_version into configured_version from public.church_settings s where singleton;
  if configured_version is not null then
    accepted_version := new.raw_user_meta_data->>'policy_version';
    if accepted_version is distinct from configured_version then
      raise exception 'Aceite a versão atual dos termos e da política de privacidade';
    end if;
  end if;
  insert into public.profiles(id, full_name, phone, birth_date, email, gender, policy_version, accepted_at)
  values (
    new.id, trim(new.raw_user_meta_data->>'full_name'), nullif(trim(new.raw_user_meta_data->>'phone'),''),
    nullif(new.raw_user_meta_data->>'birth_date','')::date, new.email,
    nullif(new.raw_user_meta_data->>'gender',''), accepted_version,
    case when accepted_version is not null then now() end
  );
  return new;
end;
$$;
-- The existing UPDATE grant includes administrative columns. Keep self-service in
-- a separate, narrowly scoped function, never in an owner UPDATE policy.
create function private.save_personal_details(person_name text, person_phone text, person_gender text, picture text)
returns void language plpgsql security definer set search_path = '' as $$
declare holder uuid := (select auth.uid());
begin
  if holder is null or not exists (select 1 from public.profiles where id = holder and status in ('pending','approved')) then
    raise insufficient_privilege;
  end if;
  if picture is not null and split_part(picture,'/',1) <> holder::text then
    raise insufficient_privilege;
  end if;
  update public.profiles set full_name = trim(person_name), phone = nullif(trim(person_phone),''),
    gender = nullif(person_gender,''), avatar_path = picture where id = holder;
end;
$$;
revoke all on function private.save_personal_details(text,text,text,text) from public, anon;
grant execute on function private.save_personal_details(text,text,text,text) to authenticated;
create function public.save_personal_details(person_name text, person_phone text, person_gender text, picture text)
returns void language sql security invoker set search_path = '' as $$
  select private.save_personal_details(person_name,person_phone,person_gender,picture);
$$;
revoke all on function public.save_personal_details(text,text,text,text) from public, anon;
grant execute on function public.save_personal_details(text,text,text,text) to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('church-avatars','church-avatars',false,5242880,array['image/jpeg','image/png','image/webp','image/avif']);
create policy own_avatar_read on storage.objects for select to authenticated
  using (bucket_id = 'church-avatars' and split_part(name,'/',1) = (select auth.uid())::text);
create policy own_avatar_add on storage.objects for insert to authenticated
  with check (bucket_id = 'church-avatars' and split_part(name,'/',1) = (select auth.uid())::text);
create policy own_avatar_remove on storage.objects for delete to authenticated
  using (bucket_id = 'church-avatars' and split_part(name,'/',1) = (select auth.uid())::text);

alter table public.departments add column contact_url public.https_url;
alter table public.departments add column is_social boolean not null default false;
update public.departments set is_social = true where title = 'Ação Social';
create unique index departments_one_social on public.departments (is_social) where is_social;

alter table public.events add column cancelled boolean not null default false;
alter table public.announcements
  add column pinned boolean not null default false,
  add column important boolean not null default false,
  add column requires_read boolean not null default false,
  add column archived boolean not null default false,
  add column expires_at timestamptz,
  add column attachment_url public.https_url,
  add column audience text check (audience in ('public','members','department','leaders','administrators')),
  add check (audience <> 'department' or department_id is not null);

create function private.is_leader() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.approved() and exists (
    select 1 from public.department_members where user_id = (select auth.uid()) and role in ('leader','vice')
  );
$$;
revoke all on function private.is_leader() from public;
grant execute on function private.is_leader() to anon, authenticated;

drop policy read_content on public.announcements;
create policy read_content on public.announcements for select to anon, authenticated using (
  private.department_manager(department_id) or (
    not archived and published_at <= now() and (expires_at is null or expires_at > now()) and (
      case audience
        when 'public' then true
        when 'members' then (select private.approved())
        when 'department' then private.department_member(department_id)
        when 'leaders' then case when department_id is null then (select private.is_leader()) else private.department_manager(department_id) end
        when 'administrators' then (select private.admin())
        else is_public or (department_id is null and (select private.approved())) or private.department_member(department_id)
      end
    )
  )
);

alter table public.worship_songs
  add column musical_key text check (length(musical_key) <= 16),
  add column lyrics_url public.https_url,
  add column chords_url public.https_url,
  add column rehearsed boolean not null default false;
alter table public.rehearsals
  add column active_song_id uuid references public.worship_songs on delete set null;
alter table public.social_campaigns
  add column starts_on date,
  add column goal_amount integer check (goal_amount > 0),
  add column progress_amount integer check (progress_amount >= 0),
  add column goal_unit text check (length(goal_unit) <= 40);
alter table public.gallery add column event_id uuid references public.events on delete set null;
create index gallery_event_idx on public.gallery(event_id);
alter table public.verses add column reflection text;
drop policy read_public on public.verses;
create policy read_published_verse on public.verses for select to anon, authenticated
  using (verse_date <= (now() at time zone 'America/Sao_Paulo')::date or (select private.admin()));

create table public.home_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  destination public.https_url,
  image_url public.image_reference,
  description text,
  position integer not null default 1 check (position > 0),
  visible boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.home_banners enable row level security;
revoke all on public.home_banners from anon, authenticated;
grant select on public.home_banners to anon;
grant select, insert, update, delete on public.home_banners to authenticated;
create policy read_home_banner on public.home_banners for select to anon, authenticated using (visible or (select private.admin()));
create policy add_home_banner on public.home_banners for insert to authenticated with check ((select private.admin()));
create policy edit_home_banner on public.home_banners for update to authenticated using ((select private.admin())) with check ((select private.admin()));
create policy delete_home_banner on public.home_banners for delete to authenticated using ((select private.admin()));

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  event_id uuid references public.events on delete cascade,
  song_id uuid references public.worship_songs on delete cascade,
  verse_id uuid references public.verses on delete cascade,
  stream_id uuid references public.streams on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(event_id,song_id,verse_id,stream_id) = 1),
  unique nulls not distinct (user_id,event_id,song_id,verse_id,stream_id)
);
alter table public.favorites enable row level security;
revoke all on public.favorites from anon, authenticated;
grant select, delete on public.favorites to authenticated;
grant insert(event_id,song_id,verse_id,stream_id) on public.favorites to authenticated;
create policy read_own_favorites on public.favorites for select to authenticated using (
  user_id = (select auth.uid()) and (select private.approved()) and (
    (event_id is not null and exists (select 1 from public.events item where item.id = event_id))
    or (song_id is not null and exists (select 1 from public.worship_songs item where item.id = song_id))
    or (verse_id is not null and exists (select 1 from public.verses item where item.id = verse_id))
    or (stream_id is not null and exists (select 1 from public.streams item where item.id = stream_id))
  )
);
create policy add_own_favorite on public.favorites for insert to authenticated with check (
  user_id = (select auth.uid()) and (select private.approved()) and (
    (event_id is not null and exists (select 1 from public.events item where item.id = event_id))
    or (song_id is not null and exists (select 1 from public.worship_songs item where item.id = song_id))
    or (verse_id is not null and exists (select 1 from public.verses item where item.id = verse_id))
    or (stream_id is not null and exists (select 1 from public.streams item where item.id = stream_id))
  )
);
create policy delete_own_favorite on public.favorites for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.approved()));
create index favorite_event_id_idx on public.favorites(event_id) where event_id is not null;
create index favorite_song_id_idx on public.favorites(song_id) where song_id is not null;
create index favorite_verse_id_idx on public.favorites(verse_id) where verse_id is not null;
create index favorite_stream_id_idx on public.favorites(stream_id) where stream_id is not null;

create table public.event_attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  event_id uuid references public.events on delete cascade,
  rehearsal_id uuid references public.rehearsals on delete cascade,
  attending boolean not null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(event_id,rehearsal_id) = 1),
  unique nulls not distinct(user_id,event_id,rehearsal_id)
);
create index attendance_event_idx on public.event_attendance(event_id);
create index attendance_rehearsal_idx on public.event_attendance(rehearsal_id);
alter table public.event_attendance enable row level security;
revoke all on public.event_attendance from anon, authenticated;
grant select on public.event_attendance to authenticated;
grant insert(event_id,rehearsal_id,attending), update(attending) on public.event_attendance to authenticated;
create policy read_attendance on public.event_attendance for select to authenticated using (
  (user_id = (select auth.uid()) and (select private.approved()) and (
    exists (select 1 from public.events e where e.id = event_id)
    or exists (select 1 from public.rehearsals r where r.id = rehearsal_id)
  )) or (select private.admin())
    or exists (select 1 from public.events e where e.id = event_id and private.department_manager(e.department_id))
    or exists (select 1 from public.rehearsals r where r.id = rehearsal_id and private.department_manager(r.department_id))
);
create policy insert_attendance on public.event_attendance for insert to authenticated with check (
  user_id = (select auth.uid()) and (select private.approved()) and (
    exists (select 1 from public.events e where e.id = event_id and not e.cancelled and e.starts_at > now())
    or exists (select 1 from public.rehearsals r where r.id = rehearsal_id and r.starts_at > now())
  )
);
create policy update_attendance on public.event_attendance for update to authenticated
  using (user_id = (select auth.uid()) and (select private.approved()))
  with check (user_id = (select auth.uid()) and (select private.approved()) and (
    exists (select 1 from public.events e where e.id = event_id and not e.cancelled and e.starts_at > now())
    or exists (select 1 from public.rehearsals r where r.id = rehearsal_id and r.starts_at > now())
  ));

create table public.event_songs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  song_id uuid not null references public.worship_songs on delete cascade,
  position integer not null check (position > 0),
  created_at timestamptz not null default now(),
  unique(event_id,position), unique(event_id,song_id)
);
create index event_songs_song_idx on public.event_songs(song_id);
alter table public.event_songs enable row level security;
revoke all on public.event_songs from anon, authenticated;
grant select, insert, update, delete on public.event_songs to authenticated;
create policy read_event_setlist on public.event_songs for select to authenticated using (
  (select private.admin()) or (
    exists (select 1 from public.events e where e.id = event_id)
    and exists (select 1 from public.worship_songs s where s.id = song_id)
  )
);
create policy add_event_setlist on public.event_songs for insert to authenticated with check (
  exists (select 1 from public.events e where e.id = event_id and e.category = 'Cultos')
  and exists (select 1 from public.worship_songs s where s.id = song_id and private.department_manager(s.department_id))
);
create policy update_event_setlist on public.event_songs for update to authenticated using (
  exists (select 1 from public.events e where e.id = event_id)
  and exists (select 1 from public.worship_songs s where s.id = song_id and private.department_manager(s.department_id))
) with check (
  exists (select 1 from public.events e where e.id = event_id and e.category = 'Cultos')
  and exists (select 1 from public.worship_songs s where s.id = song_id and private.department_manager(s.department_id))
);
create policy delete_event_setlist on public.event_songs for delete to authenticated using (
  exists (select 1 from public.events e where e.id = event_id)
  and exists (select 1 from public.worship_songs s where s.id = song_id and private.department_manager(s.department_id))
);

create table public.department_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  department_id uuid not null references public.departments on delete cascade,
  applicant_label text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now()
);
create unique index one_pending_department_request on public.department_requests(user_id,department_id) where status = 'pending';
create index department_requests_dept_idx on public.department_requests(department_id);
alter table public.department_requests enable row level security;
revoke all on public.department_requests from anon, authenticated;
grant select, insert(department_id), update(status) on public.department_requests to authenticated;
create policy read_department_request on public.department_requests for select to authenticated using (
  (user_id = (select auth.uid()) and (select private.approved())) or private.department_manager(department_id)
);
create policy add_department_request on public.department_requests for insert to authenticated with check (
  user_id = (select auth.uid()) and (select private.approved())
  and not private.department_member(department_id)
  and exists (select 1 from public.departments d where d.id = department_id)
);
create policy review_department_request on public.department_requests for update to authenticated
  using (status = 'pending' and private.department_manager(department_id))
  with check (status in ('accepted','rejected') and private.department_manager(department_id));
create function private.handle_department_request() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select full_name into new.applicant_label from public.profiles where id = new.user_id;
  elsif new.status = 'accepted' and old.status = 'pending' then
    insert into public.department_members(department_id,user_id,role)
      select new.department_id,new.user_id,'member' from public.profiles where id = new.user_id and status = 'approved'
      on conflict (department_id,user_id) do nothing;
    if not exists(select 1 from public.department_members where department_id = new.department_id and user_id = new.user_id) then
      raise exception 'O cadastro do integrante precisa estar ativo';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.handle_department_request() from public;
create trigger handle_department_request before insert or update on public.department_requests
for each row execute function private.handle_department_request();

create function private.social_manager() returns boolean language sql stable security definer set search_path = '' as $$
  select private.admin() or exists (select 1 from public.departments where is_social and private.department_manager(id));
$$;
revoke all on function private.social_manager() from public;
grant execute on function private.social_manager() to authenticated;

create table public.community_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('volunteer','help','suggestion','account_deletion')),
  body text not null check (length(trim(body)) between 1 and 1500),
  status text not null default 'pending' check (status in ('pending','reviewed')),
  created_at timestamptz not null default now()
);
create index community_requests_owner_idx on public.community_requests(user_id);
create unique index pending_deletion_request on public.community_requests(user_id) where kind='account_deletion' and status='pending';
alter table public.community_requests enable row level security;
revoke all on public.community_requests from anon, authenticated;
grant select, insert(kind,body), update(status) on public.community_requests to authenticated;
create policy community_requests_read on public.community_requests for select to authenticated using (
  (select private.admin()) or user_id = (select auth.uid()) or (kind in ('help','volunteer') and (select private.social_manager()))
);
create policy community_requests_submit on public.community_requests for insert to authenticated with check (
  user_id = (select auth.uid()) and (kind = 'account_deletion' or (select private.approved()))
);
create policy community_requests_review on public.community_requests for update to authenticated using (
  (select private.admin()) or (kind in ('help','volunteer') and (select private.social_manager()))
) with check ((select private.admin()) or (kind in ('help','volunteer') and (select private.social_manager())));

create table public.announcement_reads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  announcement_id uuid not null references public.announcements on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id,announcement_id)
);
create index announcement_reads_notice_idx on public.announcement_reads(announcement_id);
alter table public.announcement_reads enable row level security;
revoke all on public.announcement_reads from anon, authenticated;
grant select, insert(announcement_id) on public.announcement_reads to authenticated;
create policy read_announcement_receipt on public.announcement_reads for select to authenticated using (
  (select private.approved()) and (
    user_id = (select auth.uid()) or exists (
      select 1 from public.announcements a where a.id=announcement_id and private.department_manager(a.department_id)
    )
  )
);
create policy add_announcement_receipt on public.announcement_reads for insert to authenticated with check (
  user_id = (select auth.uid()) and (select private.approved())
  and exists (select 1 from public.announcements a where a.id=announcement_id and not a.archived
    and a.published_at <= now() and (a.expires_at is null or a.expires_at > now()))
);

alter table public.notifications add column category text not null default 'Avisos' check (category in ('Cultos','Eventos','Avisos','Departamentos','Louvor','Ensaios','Escalas','Ação Social','Versículo do dia','Informações administrativas'));
alter table public.notifications add column related_path text
  check (related_path ~ '^/app(/[A-Za-z0-9_-]+)*$' and length(related_path) <= 130);
create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  category text not null check (category in ('Cultos','Eventos','Avisos','Departamentos','Louvor','Ensaios','Escalas','Ação Social','Versículo do dia','Informações administrativas')),
  enabled boolean not null,
  created_at timestamptz not null default now(),
  unique(user_id,category)
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon, authenticated;
grant select, insert(category,enabled), update(enabled) on public.notification_preferences to authenticated;
create policy see_own_notification_preferences on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()) and (select private.approved()));
create policy add_own_notification_preferences on public.notification_preferences for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.approved()));
create policy edit_own_notification_preferences on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid()) and (select private.approved()))
  with check (user_id = (select auth.uid()) and (select private.approved()));

drop policy read_notification on public.notifications;
create policy read_notification on public.notifications for select to authenticated using (
  ((select private.admin()) and announcement_id is null) or (
    (select private.approved()) and published_at <= now()
    and (user_id is null or user_id = (select auth.uid()))
    and (department_id is null or private.department_member(department_id) or private.department_manager(department_id))
    and (announcement_id is null or exists (
      select 1 from public.announcements a where a.id=announcement_id and not a.archived
        and a.published_at <= now() and (a.expires_at is null or a.expires_at > now())
        and case a.audience
          when 'administrators' then (select private.admin())
          when 'leaders' then case when a.department_id is null then (select private.is_leader()) else private.department_manager(a.department_id) end
          else true
        end
    ))
  )
);
create or replace function private.announce_notification() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.notify_members and not new.archived then
    insert into public.notifications (title,description,department_id,send_push,published_at,announcement_id,category,related_path)
    values (new.title,'Consulte a publicação no Mural de Avisos.',
      case when new.audience in ('public','members','administrators') then null else new.department_id end,
      new.audience is null or new.audience not in ('leaders','administrators'),new.published_at,new.id,'Avisos','/app/avisos')
    on conflict (announcement_id) do update set title=excluded.title, department_id=excluded.department_id,
      send_push=excluded.send_push, published_at=excluded.published_at, category=excluded.category, related_path=excluded.related_path;
  else
    delete from public.notifications where announcement_id = new.id;
  end if;
  return new;
end;
$$;

create function private.notify_event_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.starts_at is distinct from old.starts_at or new.cancelled is distinct from old.cancelled then
    insert into public.notifications(title,description,user_id,send_push,category,related_path)
    select case when new.cancelled then 'Evento cancelado' else 'Programação atualizada' end,
      'Consulte a agenda para acompanhar a alteração.', a.user_id, true,'Eventos','/app/agenda/'||new.id::text
    from public.event_attendance a where a.event_id=new.id and a.attending;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_event_change() from public;
create trigger notification_event_changes after update on public.events for each row execute function private.notify_event_change();

create table public.admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles on delete set null,
  resource text not null,
  resource_id uuid,
  operation text not null check (operation in ('INSERT','UPDATE','DELETE')),
  created_at timestamptz not null default now()
);
create index admin_audit_actor_idx on public.admin_audit(actor_id);
create index admin_audit_date_idx on public.admin_audit(created_at desc);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;
grant select on public.admin_audit to authenticated;
create policy read_administrative_audit on public.admin_audit for select to authenticated using ((select private.admin()));
create function private.audit_admin_operation() returns trigger language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if (select private.admin()) or (tg_table_name <> 'profiles' and (select private.is_leader())) then
    insert into public.admin_audit(actor_id,resource,resource_id,operation)
    values (actor,tg_table_name,case when tg_op='DELETE' then old.id else new.id end,tg_op);
  end if;
  return null;
end;
$$;
revoke all on function private.audit_admin_operation() from public;
create trigger audit_obpc_profiles after insert or update or delete on public.profiles for each row execute function private.audit_admin_operation();
create trigger audit_obpc_departments after insert or update or delete on public.departments for each row execute function private.audit_admin_operation();
create trigger audit_obpc_department_members after insert or update or delete on public.department_members for each row execute function private.audit_admin_operation();
create trigger audit_obpc_church_settings after insert or update or delete on public.church_settings for each row execute function private.audit_admin_operation();
create trigger audit_obpc_home_banners after insert or update or delete on public.home_banners for each row execute function private.audit_admin_operation();
create trigger audit_obpc_service_times after insert or update or delete on public.service_times for each row execute function private.audit_admin_operation();
create trigger audit_obpc_events after insert or update or delete on public.events for each row execute function private.audit_admin_operation();
create trigger audit_obpc_announcements after insert or update or delete on public.announcements for each row execute function private.audit_admin_operation();
create trigger audit_obpc_schedules after insert or update or delete on public.schedules for each row execute function private.audit_admin_operation();
create trigger audit_obpc_worship_songs after insert or update or delete on public.worship_songs for each row execute function private.audit_admin_operation();
create trigger audit_obpc_rehearsals after insert or update or delete on public.rehearsals for each row execute function private.audit_admin_operation();
create trigger audit_obpc_rehearsal_songs after insert or update or delete on public.rehearsal_songs for each row execute function private.audit_admin_operation();
create trigger audit_obpc_event_songs after insert or update or delete on public.event_songs for each row execute function private.audit_admin_operation();
create trigger audit_obpc_social_campaigns after insert or update or delete on public.social_campaigns for each row execute function private.audit_admin_operation();
create trigger audit_obpc_streams after insert or update or delete on public.streams for each row execute function private.audit_admin_operation();
create trigger audit_obpc_gallery after insert or update or delete on public.gallery for each row execute function private.audit_admin_operation();
create trigger audit_obpc_verses after insert or update or delete on public.verses for each row execute function private.audit_admin_operation();
create trigger audit_obpc_donation_options after insert or update or delete on public.donation_options for each row execute function private.audit_admin_operation();

create or replace function public.claim_obpc_pushes()
returns table (notification_id uuid, subscription_id uuid, endpoint text, p256dh text, auth_key text)
language sql security definer set search_path = '' as $$
  with candidates as (
    select n.id as notification, s.id as subscription
    from public.notifications n
    join public.push_subscriptions s on (n.user_id is null or s.user_id = n.user_id)
    join public.profiles p on p.id = s.user_id
    join auth.users u on u.id = s.user_id
    left join private.push_deliveries d on d.notification_id = n.id and d.subscription_id = s.id
    where n.send_push and n.published_at <= now() and n.published_at >= now() - interval '2 days'
      and p.status = 'approved' and u.email_confirmed_at is not null
      and not exists (select 1 from public.notification_preferences pref
        where pref.user_id = s.user_id and pref.category = n.category and not pref.enabled)
      and (n.announcement_id is null or exists (select 1 from public.announcements a
        where a.id = n.announcement_id and not a.archived and (a.expires_at is null or a.expires_at > now())))
      and (n.department_id is null or exists (
        select 1 from public.department_members m where m.department_id = n.department_id and m.user_id = s.user_id
      ))
      and (d.notification_id is null or (not d.sent and d.attempts < 5 and d.claimed_until < now()))
    order by n.published_at, s.id
    limit 30
  ), leased as (
    insert into private.push_deliveries as delivery (notification_id,subscription_id,claimed_until)
    select notification,subscription,now() + interval '3 minutes' from candidates
    on conflict (notification_id,subscription_id) do update
      set claimed_until = excluded.claimed_until, attempts = delivery.attempts + 1
      where not delivery.sent and delivery.attempts < 5 and delivery.claimed_until < now()
    returning delivery.notification_id, delivery.subscription_id
  )
  select leased.notification_id, leased.subscription_id, s.endpoint, s.p256dh, s.auth_key
  from leased join public.push_subscriptions s on s.id = leased.subscription_id;
$$;

alter table public.streams add column live_verified_at timestamptz;
revoke insert, update on public.streams from authenticated;
grant insert(title,starts_at,description,youtube_url,visible), update(title,starts_at,description,youtube_url,visible)
  on public.streams to authenticated;
grant select, update(live_verified_at) on public.streams to service_role;

alter table public.worship_videos add column song_id uuid references public.worship_songs on delete set null;
create index worship_video_song_idx on public.worship_videos(song_id);
alter table public.social_actions add column gallery_id uuid references public.gallery on delete set null;
create index social_action_gallery_idx on public.social_actions(gallery_id);

alter table public.events add column series_id uuid;
create index events_series_idx on public.events(series_id) where series_id is not null;

create function public.mark_inbox_read() returns void
language sql security invoker set search_path = '' as $$
  insert into public.notification_reads(notification_id)
  select n.id from public.notifications n where n.published_at <= now()
  on conflict (notification_id,user_id) do nothing;
$$;
revoke all on function public.mark_inbox_read() from public, anon;
grant execute on function public.mark_inbox_read() to authenticated;
