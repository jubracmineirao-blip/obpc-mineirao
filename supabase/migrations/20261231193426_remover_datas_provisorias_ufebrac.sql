delete from public.agenda_recurrences
where rule_key in (
  'obpc:ufebrac:october-congress-10',
  'obpc:ufebrac:october-congress-11'
);
