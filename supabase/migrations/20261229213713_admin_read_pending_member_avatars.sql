create policy admin_read_pending_member_avatars
on storage.objects for select to authenticated
using (
  bucket_id = 'church-avatars'
  and (select private.admin())
  and exists (
    select 1 from public.profiles p
    where p.avatar_path = storage.objects.name
      and p.status = 'pending'
  )
);
