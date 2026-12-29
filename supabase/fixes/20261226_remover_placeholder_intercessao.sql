-- Remove somente o placeholder sem horário confirmado de Intercessão.
-- Programações futuras com horário ou descrição real permanecem intactas.
begin;
delete from public.department_programs p
using public.departments d
where d.id=p.department_id
 and lower(trim(d.title))='intercessão'
 and lower(trim(p.title))='intercessão'
 and p.program_time is null
 and lower(trim(coalesce(p.description,'')))='horário a confirmar.';
commit;
