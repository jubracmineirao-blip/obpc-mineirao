alter table public.agenda_recurrences
  drop constraint if exists agenda_recurrences_recurrence_type_check;

alter table public.agenda_recurrences
  add constraint agenda_recurrences_recurrence_type_check
  check (recurrence_type in (
    'monthly_nth_weekday',
    'annual_date',
    'annual_month_weekday',
    'annual_last_weekday',
    'date_range'
  ));

alter table public.agenda_recurrences
  drop constraint if exists agenda_recurrences_valid_rule;

alter table public.agenda_recurrences
  add constraint agenda_recurrences_valid_rule check (
    (recurrence_type = 'monthly_nth_weekday' and weekday is not null and week_of_month is not null)
    or recurrence_type = 'annual_date'
    or (recurrence_type = 'annual_month_weekday' and weekday is not null)
    or (recurrence_type = 'annual_last_weekday' and weekday is not null)
    or (recurrence_type = 'date_range' and end_on is not null)
  );

update public.agenda_recurrences
set active = false
where rule_key in ('obpc:jubrac:september-26', 'obpc:jubrac:september-27');

update public.agenda_recurrences
set title = 'Campanha Outubro Rosa · UFEBRAC', category = 'Campanhas'
where rule_key in ('obpc:ufebrac:october-thursday', 'obpc:ufebrac:october-sunday');

update public.agenda_recurrences
set title = 'Campanha Novembro Azul · UMASBRAC', category = 'Campanhas'
where rule_key in ('obpc:umasbrac:november-thursday', 'obpc:umasbrac:november-sunday');

insert into public.agenda_recurrences
  (rule_key, title, category, recurrence_type, starts_on, weekday, start_time, department_id, is_public, active)
select rules.rule_key, rules.title, rules.category, rules.recurrence_type, rules.starts_on::date,
       rules.weekday, rules.start_time::time, d.id, true, true
from (values
  ('obpc:jubrac:july-last-saturday', 'Congresso da JUBRAC · Sábado', 'Congressos', 'annual_last_weekday', '2027-07-01', 6, null),
  ('obpc:jubrac:july-last-sunday', 'Congresso da JUBRAC · Domingo', 'Congressos', 'annual_last_weekday', '2027-07-01', 0, null),
  ('obpc:ufebrac:october-congress-10', 'Congresso da UFEBRAC · Dia 10', 'Congressos', 'annual_date', '2027-10-10', null, null),
  ('obpc:ufebrac:october-congress-11', 'Congresso da UFEBRAC · Dia 11', 'Congressos', 'annual_date', '2027-10-11', null, null)
) as rules(rule_key, title, category, recurrence_type, starts_on, weekday, start_time)
join public.departments d on d.title = case
  when rules.rule_key like 'obpc:jubrac:%' then 'JUBRAC'
  else 'UFEBRAC'
end
on conflict (rule_key) do update
set title = excluded.title,
    category = excluded.category,
    recurrence_type = excluded.recurrence_type,
    starts_on = excluded.starts_on,
    weekday = excluded.weekday,
    start_time = excluded.start_time,
    department_id = excluded.department_id,
    is_public = true,
    active = true;
