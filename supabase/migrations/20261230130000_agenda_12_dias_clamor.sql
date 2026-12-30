alter table public.agenda_recurrences
  drop constraint agenda_recurrences_recurrence_type_check;

alter table public.agenda_recurrences
  add constraint agenda_recurrences_recurrence_type_check
  check (recurrence_type in ('monthly_nth_weekday','annual_date','annual_month_weekday','date_range'));

alter table public.agenda_recurrences
  drop constraint agenda_recurrences_valid_rule;

alter table public.agenda_recurrences
  add constraint agenda_recurrences_valid_rule check (
    (recurrence_type = 'monthly_nth_weekday' and weekday is not null and week_of_month is not null)
    or (recurrence_type = 'annual_date')
    or (recurrence_type = 'annual_month_weekday' and weekday is not null)
    or (recurrence_type = 'date_range' and end_on is not null)
  );

insert into public.agenda_recurrences
  (rule_key,title,category,recurrence_type,starts_on,end_on,start_time,description,is_public,active)
values
  ('obpc:clamor-12-dias:2027-01-03','12 Dias de Clamor','Eventos especiais','date_range','2027-01-03','2027-01-14',null,'12 dias de clamor, de 3 a 14 de janeiro.',true,true)
on conflict (rule_key) do nothing;
