-- Supabase has pg_cron; portable test databases may not.
do $$
begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') then
  create extension if not exists pg_cron;
  perform cron.schedule('obpc-aniversarios-diarios','0 12 * * *','select private.notify_birthdays()');
 end if;
end $$;
