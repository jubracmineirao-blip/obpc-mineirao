delete from public.department_programs p
using public.departments d
where p.department_id = d.id
  and p.weekday = 2
  and ((d.title = 'Intercessão' and p.title = 'Intercessão')
    or (d.title = 'UFEBRAC' and p.title = 'Ensaio da UFEBRAC'));
