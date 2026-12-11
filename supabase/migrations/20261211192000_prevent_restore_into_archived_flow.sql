create or replace function public.admin_restore_students(p_actor_id uuid, p_student_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not exists (select 1 from public.user_roles where user_id=p_actor_id and role='admin') then raise exception 'Недостаточно прав'; end if;
  update public.profiles set archived_at=null, archived_by=null, archived_by_group_id=null
   where id=any(p_student_ids) and archived_at is not null and archived_by_group_id is null
     and not exists (
       select 1 from public.group_students gs join public.student_groups g on g.id=gs.group_id
       where gs.student_id=profiles.id and g.archived_at is not null
     );
  get diagnostics v_count = row_count;
  insert into public.commerce_audit(actor_id,action,details) values(p_actor_id,'students_restored',jsonb_build_object('student_ids',p_student_ids,'count',v_count));
  return v_count;
end $$;

revoke all on function public.admin_restore_students(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.admin_restore_students(uuid,uuid[]) to service_role;
