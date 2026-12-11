begin;

alter table public.profiles
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references auth.users(id),
  add column if not exists archived_by_group_id uuid references public.student_groups(id);

alter table public.student_groups
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references auth.users(id);

alter table public.course_orders
  alter column legal_version drop not null,
  alter column terms_accepted_at drop not null,
  add column if not exists admin_recorded boolean not null default false,
  add column if not exists access_revoked_at timestamptz,
  add column if not exists access_revoked_by uuid references auth.users(id);

create or replace function public.admin_archive_students(p_actor_id uuid, p_student_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not exists (select 1 from public.user_roles where user_id=p_actor_id and role='admin') then raise exception 'Недостаточно прав'; end if;
  if coalesce(cardinality(p_student_ids),0)=0 then return 0; end if;
  update public.profiles set archived_at=now(), archived_by=p_actor_id, archived_by_group_id=null
   where id=any(p_student_ids) and archived_at is null;
  get diagnostics v_count = row_count;
  insert into public.commerce_audit(actor_id,action,details)
    values(p_actor_id,'students_archived',jsonb_build_object('student_ids',p_student_ids,'count',v_count));
  return v_count;
end $$;

create or replace function public.admin_restore_students(p_actor_id uuid, p_student_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not exists (select 1 from public.user_roles where user_id=p_actor_id and role='admin') then raise exception 'Недостаточно прав'; end if;
  update public.profiles set archived_at=null, archived_by=null, archived_by_group_id=null
   where id=any(p_student_ids) and archived_at is not null and archived_by_group_id is null;
  get diagnostics v_count = row_count;
  insert into public.commerce_audit(actor_id,action,details) values(p_actor_id,'students_restored',jsonb_build_object('student_ids',p_student_ids,'count',v_count));
  return v_count;
end $$;

create or replace function public.admin_archive_student_group(p_actor_id uuid, p_group_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not exists (select 1 from public.user_roles where user_id=p_actor_id and role='admin') then raise exception 'Недостаточно прав'; end if;
  perform 1 from public.student_groups where id=p_group_id and archived_at is null for update;
  if not found then raise exception 'Поток не найден или уже архивирован'; end if;
  update public.student_groups set archived_at=now(), archived_by=p_actor_id where id=p_group_id;
  update public.profiles p set archived_at=now(), archived_by=p_actor_id, archived_by_group_id=p_group_id
   where p.archived_at is null and exists(select 1 from public.group_students gs where gs.group_id=p_group_id and gs.student_id=p.id);
  get diagnostics v_count = row_count;
  insert into public.commerce_audit(actor_id,action,subject_id,details) values(p_actor_id,'student_group_archived',p_group_id,jsonb_build_object('student_count',v_count));
  return v_count;
end $$;

create or replace function public.admin_restore_student_group(p_actor_id uuid, p_group_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not exists (select 1 from public.user_roles where user_id=p_actor_id and role='admin') then raise exception 'Недостаточно прав'; end if;
  update public.student_groups set archived_at=null, archived_by=null where id=p_group_id and archived_at is not null;
  if not found then raise exception 'Архивный поток не найден'; end if;
  update public.profiles set archived_at=null, archived_by=null, archived_by_group_id=null where archived_by_group_id=p_group_id;
  get diagnostics v_count = row_count;
  insert into public.commerce_audit(actor_id,action,subject_id,details) values(p_actor_id,'student_group_restored',p_group_id,jsonb_build_object('student_count',v_count));
  return v_count;
end $$;

create or replace function public.admin_set_student_full_payment(p_actor_id uuid, p_student_id uuid, p_paid boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_price integer; v_order public.course_orders; v_enrollment public.course_enrollments;
begin
  if not exists (select 1 from public.user_roles where user_id=p_actor_id and role='admin') then raise exception 'Недостаточно прав'; end if;
  select * into v_enrollment from public.course_enrollments where user_id=p_student_id for update;
  if not found then raise exception 'Зачисление студента не найдено'; end if;
  select * into v_order from public.course_orders where user_id=p_student_id and (status='paid' or admin_recorded=true)
    order by case when status='paid' and access_revoked_at is null then 0 else 1 end, created_at desc limit 1 for update;
  if p_paid then
    if not found then
      select price_kopecks into v_price from public.commerce_settings where id=true;
      insert into public.course_orders(user_id,request_id,status,format,price_kopecks,legal_version,terms_accepted_at,admin_comment,paid_at,reviewed_by,admin_recorded)
      values(p_student_id,gen_random_uuid(),'paid','individual',v_price,null,null,'Оплата отмечена администратором',now(),p_actor_id,true) returning * into v_order;
    elsif v_order.access_revoked_at is not null then
      update public.course_orders set access_revoked_at=null, access_revoked_by=null where id=v_order.id returning * into v_order;
    end if;
    update public.course_enrollments set kind='individual',status='pending_start',order_id=v_order.id,updated_at=now() where user_id=p_student_id;
    insert into public.commerce_audit(actor_id,action,subject_id,details) values(p_actor_id,'admin_payment_recorded',v_order.id,jsonb_build_object('student_id',p_student_id,'amount_kopecks',v_order.total_kopecks));
  else
    if not found or v_order.access_revoked_at is null then
      if found then update public.course_orders set access_revoked_at=now(),access_revoked_by=p_actor_id where id=v_order.id returning * into v_order; end if;
      update public.course_enrollments set status='revoked',updated_at=now() where user_id=p_student_id;
      insert into public.commerce_audit(actor_id,action,subject_id,details) values(p_actor_id,'admin_course_access_revoked',case when v_order.id is null then p_student_id else v_order.id end,jsonb_build_object('student_id',p_student_id));
    end if;
  end if;
  return jsonb_build_object('paid',p_paid,'order_id',v_order.id,'amount_kopecks',v_order.total_kopecks,'paid_at',v_order.paid_at);
end $$;

create or replace function private.can_access_lesson(p_user_id uuid,p_lesson_day integer)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.course_enrollments e
    where e.user_id=p_user_id and e.status<>'revoked' and (
      exists(select 1 from public.course_orders o where o.user_id=p_user_id and o.status='paid' and o.access_revoked_at is null
        and (o.id=e.order_id or o.admin_recorded) and p_lesson_day between 1 and 14)
      or (e.kind='legacy' and e.status in ('active','completed') and exists (
        select 1 from public.profiles p where p.id=p_user_id and p.course_start_at is not null
          and (now() at time zone 'Europe/Moscow')::date >= (p.course_start_at at time zone 'Europe/Moscow')::date+(p_lesson_day-1)
      )) or (e.kind='trial' and e.status='trial' and p_lesson_day=1 and exists (
        select 1 from auth.users u join public.commerce_settings s on s.id=true
        where u.id=p_user_id and u.email_confirmed_at is not null and s.registration_enabled and s.trial_enabled and p_lesson_day=any(s.trial_days)
      )) or (e.kind in ('individual','group') and e.status in ('active','completed') and e.starts_at is not null and e.access_until>now()
        and now() >= e.starts_at+((p_lesson_day-1)*interval '1 day'))
    )
  );
$$;

revoke all on function public.admin_archive_students(uuid,uuid[]) from public,anon,authenticated;
revoke all on function public.admin_restore_students(uuid,uuid[]) from public,anon,authenticated;
revoke all on function public.admin_archive_student_group(uuid,uuid) from public,anon,authenticated;
revoke all on function public.admin_restore_student_group(uuid,uuid) from public,anon,authenticated;
revoke all on function public.admin_set_student_full_payment(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.admin_archive_students(uuid,uuid[]) to service_role;
grant execute on function public.admin_restore_students(uuid,uuid[]) to service_role;
grant execute on function public.admin_archive_student_group(uuid,uuid) to service_role;
grant execute on function public.admin_restore_student_group(uuid,uuid) to service_role;
grant execute on function public.admin_set_student_full_payment(uuid,uuid,boolean) to service_role;
grant execute on function private.can_access_lesson(uuid,integer) to authenticated,service_role;

notify pgrst,'reload schema';
commit;
