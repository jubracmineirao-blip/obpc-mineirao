-- Allow short mobile video files in existing private department albums.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','video/quicktime']
where id = 'church-gallery';

alter table public.gallery_photos drop constraint if exists gallery_photos_storage_path_check;
alter table public.gallery_photos add constraint gallery_photos_storage_path_check check (
  storage_path ~ '^photos/[a-f0-9-]{36}\.(jpg|png|webp|avif|mp4|webm|mov)$'
  or storage_path ~ ('^photos/' || gallery_id::text || '/[a-f0-9-]{36}\.(jpg|png|webp|avif|mp4|webm|mov)$')
);

create or replace function private.can_manage_album_file(path text, may_delete boolean default false)
returns boolean language sql stable security invoker set search_path = '' as $$
  select path ~ '^photos/[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp|avif|mp4|webm|mov)$' and exists (
    select 1 from public.gallery a
    where a.id::text=split_part(path,'/',2) and private.department_manager(a.department_id,may_delete)
  );
$$;
