alter table public.gallery drop constraint if exists gallery_category_check;
alter table public.gallery add constraint gallery_category_check check (category = any (array['Cultos','Congressos','Eventos','Ação Social','Departamentos','Momentos especiais','Fotos da igreja']::text[]));
