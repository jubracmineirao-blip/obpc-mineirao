-- Let pending applicants opt in to device notifications before approval.
drop policy if exists own_subscription on public.push_subscriptions;
create policy own_subscription on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.status in ('pending','approved')
  ))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.status in ('pending','approved')
  ));

create function private.notify_profile_approval() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' and not exists (
    select 1 from public.notifications n
    where n.user_id = new.id and n.title = U&'Sua solicita\00e7\00e3o na OBPC foi conclu\00edda'
  ) then
    insert into public.notifications (title, description, user_id, send_push, published_at, category, related_path)
    values (
      U&'Sua solicita\00e7\00e3o na OBPC foi conclu\00edda',
      'Seja bem-vindo(a)!', new.id, true, now(), 'Avisos', '/app'
    );
  end if;
  return new;
end;
$$;
revoke all on function private.notify_profile_approval() from public, anon, authenticated;
create trigger profiles_approval_notification
  after update of status on public.profiles
  for each row execute function private.notify_profile_approval();