alter table public.gallery_photos alter column image_url drop not null;
alter table public.gallery_photos add column storage_path text unique
  check (storage_path ~ '^photos/[a-f0-9-]{36}\.(jpg|png|webp|avif)$');
alter table public.gallery_photos add constraint exactly_one_gallery_image
  check ((image_url is null) <> (storage_path is null));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values
  ('church-gallery','church-gallery',false,5242880,array['image/jpeg','image/png','image/webp','image/avif']),
  ('church-documents','church-documents',false,5242880,array['application/pdf']);

create policy visible_gallery_images on storage.objects for select to anon, authenticated using (
  bucket_id = 'church-gallery' and ((select private.admin()) or
    exists (select 1 from public.gallery_photos photo where photo.storage_path = storage.objects.name))
);
create policy admin_upload_gallery_images on storage.objects for insert to authenticated
  with check (bucket_id = 'church-gallery' and (select private.admin()));
create policy admin_remove_gallery_images on storage.objects for delete to authenticated
  using (bucket_id = 'church-gallery' and (select private.admin()));

create policy admin_read_church_documents on storage.objects for select to authenticated
  using (bucket_id = 'church-documents' and (select private.admin()));
create policy admin_upload_church_documents on storage.objects for insert to authenticated
  with check (bucket_id = 'church-documents' and (select private.admin()));
create policy admin_remove_church_documents on storage.objects for delete to authenticated
  using (bucket_id = 'church-documents' and (select private.admin()));

alter table public.notifications add column published_at timestamptz not null default now();
alter table public.notifications add column announcement_id uuid unique references public.announcements on delete cascade;
alter table public.announcements add column notify_members boolean not null default false;

drop policy read_notification on public.notifications;
drop policy manage_admin on public.notifications;
create policy read_notification on public.notifications for select to authenticated using (
  ((select private.admin()) and announcement_id is null) or ((select private.approved()) and published_at <= now() and
    ((user_id is null and department_id is null)
      or user_id = (select auth.uid()) or private.department_member(department_id)))
);
create policy add_notification on public.notifications for insert to authenticated
  with check ((select private.admin()) and announcement_id is null);
create policy edit_notification on public.notifications for update to authenticated
  using ((select private.admin()) and announcement_id is null)
  with check ((select private.admin()) and announcement_id is null);
create policy delete_notification on public.notifications for delete to authenticated
  using ((select private.admin()) and announcement_id is null);

create function private.announce_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.notify_members then
    insert into public.notifications (title,description,department_id,send_push,published_at,announcement_id)
    values (new.title,'Consulte a publicação no Mural de Avisos.',new.department_id,true,new.published_at,new.id)
    on conflict (announcement_id) do update set title = excluded.title, department_id = excluded.department_id,
      published_at = excluded.published_at;
  else
    delete from public.notifications where announcement_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.announce_notification() from public, anon, authenticated;
create trigger announcement_notification after insert or update on public.announcements
  for each row execute function private.announce_notification();

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  endpoint text not null check (
    length(endpoint) <= 2048 and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^[:space:]]+$'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;
create policy own_subscription on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid()) and (select private.approved()))
  with check (user_id = (select auth.uid()) and (select private.approved()));

create table private.push_deliveries (
  notification_id uuid not null references public.notifications on delete cascade,
  subscription_id uuid not null references public.push_subscriptions on delete cascade,
  attempts integer not null default 1,
  claimed_until timestamptz not null,
  sent boolean not null default false,
  primary key (notification_id, subscription_id)
);
alter table private.push_deliveries enable row level security;
create index push_delivery_subscription on private.push_deliveries(subscription_id);
create index notification_push_available on public.notifications(published_at) where send_push;

create function public.claim_obpc_pushes()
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

create function public.finish_obpc_push(notification uuid, subscription uuid) returns void
language sql security definer set search_path = '' as $$
  update private.push_deliveries set sent = true where notification_id = notification and subscription_id = subscription;
$$;
revoke all on function public.claim_obpc_pushes(), public.finish_obpc_push(uuid,uuid) from public, anon, authenticated;
grant execute on function public.claim_obpc_pushes(), public.finish_obpc_push(uuid,uuid) to service_role;
