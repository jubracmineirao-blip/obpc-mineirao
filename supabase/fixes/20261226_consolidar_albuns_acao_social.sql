-- Consolida os álbuns de Ação Social criados pela importação de 26/12/2026.
-- As fotos importadas são cópias byte a byte das fotos dos álbuns originais.
-- A transação para com erro se encontrar alguma foto sem par; nesse caso nada é removido.
begin;
do $$
declare
 social_id uuid;
 social_leader_photo text;
 pair record;
 leader_album_id uuid;
begin
 select id,leadership_image_url into social_id,social_leader_photo
 from public.departments where is_social limit 1;
 if social_id is null then raise exception 'Departamento de Ação Social não encontrado.'; end if;
 for pair in
  select duplicate_album.id as duplicate_id,original_album.id as original_id
  from public.gallery duplicate_album
  join public.gallery original_album
   on original_album.department_id=duplicate_album.department_id
   and original_album.title=left(duplicate_album.title,length(duplicate_album.title)-length(' · 2026 · acervo oficial'))
  where duplicate_album.department_id=social_id
   and duplicate_album.title like '% · 2026 · acervo oficial'
 loop
  if exists(
   select 1 from public.gallery_photos duplicate_photo
   where duplicate_photo.gallery_id=pair.duplicate_id
    and not exists(
     select 1 from public.gallery_photos original_photo
     where original_photo.gallery_id=pair.original_id
      and lower(regexp_replace(split_part(original_photo.image_url,'?',1),'^.*/',''))
        = lower(regexp_replace(split_part(duplicate_photo.image_url,'?',1),'^.*/',''))
    )
  ) then raise exception 'Há foto sem par no álbum original; nenhum álbum foi removido.'; end if;
  update public.social_actions set gallery_id=pair.original_id where gallery_id=pair.duplicate_id;
  delete from public.gallery_photos where gallery_id=pair.duplicate_id;
  delete from public.gallery where id=pair.duplicate_id;
 end loop;
 select id into leader_album_id from public.gallery
  where department_id=social_id and title='Momentos de Ação Social · acervo oficial' limit 1;
 if leader_album_id is not null then
  if exists(select 1 from public.social_actions where gallery_id=leader_album_id) then
   raise exception 'Ações sociais ainda apontam para o álbum de liderança; nenhum álbum foi removido.';
  end if;
  if social_leader_photo is null or exists(
   select 1 from public.gallery_photos
   where gallery_id=leader_album_id and image_url is distinct from social_leader_photo
  ) then raise exception 'O álbum de liderança contém foto diferente; nenhum álbum foi removido.'; end if;
  delete from public.gallery_photos where gallery_id=leader_album_id;
  delete from public.gallery where id=leader_album_id;
 end if;
end $$;
commit;
