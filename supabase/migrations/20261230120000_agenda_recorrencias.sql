create table if not exists public.agenda_recurrences (
  id uuid primary key default gen_random_uuid(),
  rule_key text unique,
  title text not null check (length(trim(title)) between 1 and 180),
  category text not null check (category in ('Cultos','Congressos','Campanhas','Reuniões','Eventos especiais','Departamentos','Ensaios','Ações sociais')),
  recurrence_type text not null check (recurrence_type in ('monthly_nth_weekday','annual_date','annual_month_weekday')),
  starts_on date not null,
  weekday smallint check (weekday between 0 and 6),
  week_of_month smallint check (week_of_month between 1 and 5),
  start_time time,
  end_on date,
  location text,
  description text,
  department_id uuid references public.departments(id) on delete set null,
  is_public boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint agenda_recurrences_valid_rule check (
    (recurrence_type = 'monthly_nth_weekday' and weekday is not null and week_of_month is not null)
    or (recurrence_type = 'annual_date')
    or (recurrence_type = 'annual_month_weekday' and weekday is not null)
  ),
  constraint agenda_recurrences_valid_range check (end_on is null or end_on >= starts_on)
);

create index if not exists agenda_recurrences_active_start_idx
  on public.agenda_recurrences (active, starts_on);

alter table public.agenda_recurrences enable row level security;
revoke all on public.agenda_recurrences from public, anon, authenticated;
grant select on public.agenda_recurrences to anon, authenticated;
grant insert, update, delete on public.agenda_recurrences to authenticated;

create policy agenda_recurrences_read on public.agenda_recurrences
  for select to anon, authenticated
  using (is_public or private.department_member(department_id) or private.department_manager(department_id));
create policy agenda_recurrences_add on public.agenda_recurrences
  for insert to authenticated
  with check (private.department_manager(department_id));
create policy agenda_recurrences_edit on public.agenda_recurrences
  for update to authenticated
  using (private.department_manager(department_id))
  with check (private.department_manager(department_id));
create policy agenda_recurrences_remove on public.agenda_recurrences
  for delete to authenticated
  using (private.department_manager(department_id, true));

insert into public.agenda_recurrences
  (rule_key,title,category,recurrence_type,starts_on,weekday,week_of_month,start_time,department_id,is_public)
values
  ('obpc:menibrac:fifth-sunday','Culto da MENIBRAC','Cultos','monthly_nth_weekday','2027-01-31',0,5,'19:00','5ddfe6d4-a3d0-4b24-b28f-a8ee99d24aff',true),
  ('obpc:social:fourth-saturday','Ação Social','Ações sociais','monthly_nth_weekday','2027-01-23',6,4,null,'7d1a0884-30cf-4c15-86f0-9cba1487b77f',true),
  ('obpc:social:fourth-sunday','Culto da Ação Social','Cultos','monthly_nth_weekday','2027-01-24',0,4,'19:00','7d1a0884-30cf-4c15-86f0-9cba1487b77f',true),
  ('obpc:ufebrac:october-thursday','Congresso da UFEBRAC','Congressos','annual_month_weekday','2027-10-07',4,null,'20:00','2a011b7f-23d9-4d2d-a9f9-1b043ea1ad71',true),
  ('obpc:ufebrac:october-sunday','Congresso da UFEBRAC','Congressos','annual_month_weekday','2027-10-03',0,null,'19:00','2a011b7f-23d9-4d2d-a9f9-1b043ea1ad71',true),
  ('obpc:umasbrac:november-thursday','Congresso da UMASBRAC','Congressos','annual_month_weekday','2027-11-04',4,null,'20:00','e1c45f95-9c2b-4242-8464-3c69ac38399c',true),
  ('obpc:umasbrac:november-sunday','Congresso da UMASBRAC','Congressos','annual_month_weekday','2027-11-07',0,null,'19:00','e1c45f95-9c2b-4242-8464-3c69ac38399c',true),
  ('obpc:jubrac:september-26','Congresso da JUBRAC · Dia 26','Congressos','annual_date','2027-09-26',null,null,'19:00','eb83eb83-6022-44cf-8ef7-e67776bca135',true),
  ('obpc:jubrac:september-27','Congresso da JUBRAC · Dia 27','Congressos','annual_date','2027-09-27',null,null,'19:00','eb83eb83-6022-44cf-8ef7-e67776bca135',true)
on conflict (rule_key) do nothing;
