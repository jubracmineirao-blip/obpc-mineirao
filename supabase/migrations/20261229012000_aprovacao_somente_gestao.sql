-- A manager's approval is the app-level access gate; notification categories are not opt-out controls.
create or replace function private.approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'approved');
$$;

create or replace function public.claim_obpc_pushes()
returns table (notification_id uuid, subscription_id uuid, endpoint text, p256dh text, auth_key text)
language sql security definer set search_path = '' as $$
  with candidates as (
    select n.id as notification, s.id as subscription
    from public.notifications n
    join public.push_subscriptions s on (n.user_id is null or s.user_id = n.user_id)
    join public.profiles p on p.id = s.user_id
    left join private.push_deliveries d on d.notification_id = n.id and d.subscription_id = s.id
    where n.send_push and n.published_at <= now() and n.published_at >= now() - interval '2 days'
      and p.status = 'approved'
      and (n.announcement_id is null or exists (select 1 from public.announcements a
        where a.id = n.announcement_id and not a.archived and (a.expires_at is null or a.expires_at > now())))
      and (n.department_id is null or exists (
        select 1 from public.department_members m where m.department_id = n.department_id and m.user_id = s.user_id
      ))
      and (n.event_id is null or exists (
        select 1 from public.events e join public.event_attendance a on a.event_id = e.id
        where e.id = n.event_id and a.user_id = s.user_id and a.attending
          and (e.is_public or e.department_id is null or p.role = 'admin' or exists (
            select 1 from public.department_members m where m.department_id = e.department_id and m.user_id = s.user_id
          ))
      ))
      and (d.notification_id is null or (not d.sent and d.attempts < 5 and d.claimed_until < now()))
    order by n.published_at, s.id
    limit 30
  ), leased as (
    insert into private.push_deliveries as delivery (notification_id, subscription_id, claimed_until)
    select notification, subscription, now() + interval '3 minutes' from candidates
    on conflict (notification_id, subscription_id) do update
      set claimed_until = excluded.claimed_until, attempts = delivery.attempts + 1
      where not delivery.sent and delivery.attempts < 5 and delivery.claimed_until < now()
    returning delivery.notification_id, delivery.subscription_id
  )
  select leased.notification_id, leased.subscription_id, s.endpoint, s.p256dh, s.auth_key
  from leased join public.push_subscriptions s on s.id = leased.subscription_id;
$$;