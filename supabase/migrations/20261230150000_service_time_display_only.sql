alter table public.service_times
  add column if not exists calendar_enabled boolean not null default true;

insert into public.service_times (title, weekday, service_time, calendar_enabled)
select 'Culto', 2, '20:00', false
where not exists (select 1 from public.service_times where weekday = 2);
