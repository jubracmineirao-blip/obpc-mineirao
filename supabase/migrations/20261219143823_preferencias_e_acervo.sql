alter table public.departments add column vice_image_url public.image_reference;
grant update(vice_image_url) on public.departments to authenticated;
-- Preferences are non-authorizing data; roles are never read from user_metadata.
create function private.initial_notification_preferences() returns trigger
language plpgsql security definer set search_path='' as $$
declare choices jsonb;
begin
 select raw_user_meta_data->'notification_categories' into choices from auth.users where id=new.id;
 if choices is null or jsonb_typeof(choices)<>'array' then return new; end if;
 insert into public.notification_preferences(user_id,category,enabled)
 select new.id,category, choices ? category
 from unnest(array['Cultos','Eventos','Avisos','Departamentos','Louvor','Ensaios','Escalas','Ação Social','Versículo do dia','Informações administrativas']) as category;
 return new;
end;
$$;
revoke all on function private.initial_notification_preferences() from public,anon,authenticated;
create trigger initial_notification_preferences after insert on public.profiles for each row execute function private.initial_notification_preferences();
notify pgrst,'reload schema';
