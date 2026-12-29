-- Exclusão delegada explicitamente pelo administrador; vínculos existentes preservados.
alter table public.department_members add column can_delete boolean not null default false;
grant insert(can_delete), update(can_delete) on public.department_members to authenticated;
comment on column public.department_members.can_delete is 'Autoriza exclusão pelo vice-líder somente neste departamento. Apenas administradores alteram vínculos via RLS.';
create or replace function private.department_manager(dept uuid, leader_only boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select private.admin() or (private.approved() and exists(
 select 1 from public.department_members m where m.department_id=dept and m.user_id=(select auth.uid())
 and (m.role='leader' or (m.role='vice' and (not leader_only or m.can_delete)))));
$$;
