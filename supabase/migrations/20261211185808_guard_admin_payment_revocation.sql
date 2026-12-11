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
      if coalesce(v_price, 0) <= 0 then raise exception 'Не задана стоимость полного курса'; end if;
      insert into public.course_orders(user_id,request_id,status,format,price_kopecks,legal_version,terms_accepted_at,admin_comment,paid_at,reviewed_by,admin_recorded)
      values(p_student_id,gen_random_uuid(),'paid','individual',v_price,null,null,'Оплата отмечена администратором',now(),p_actor_id,true) returning * into v_order;
    elsif v_order.access_revoked_at is not null then
      update public.course_orders set access_revoked_at=null, access_revoked_by=null where id=v_order.id returning * into v_order;
    end if;
    update public.course_enrollments set kind='individual',status='pending_start',order_id=v_order.id,updated_at=now() where user_id=p_student_id;
    insert into public.commerce_audit(actor_id,action,subject_id,details) values(p_actor_id,'admin_payment_recorded',v_order.id,jsonb_build_object('student_id',p_student_id,'amount_kopecks',v_order.total_kopecks));
  elsif found and v_order.access_revoked_at is null then
    update public.course_orders set access_revoked_at=now(),access_revoked_by=p_actor_id where id=v_order.id returning * into v_order;
    update public.course_enrollments set status='revoked',updated_at=now() where user_id=p_student_id and order_id=v_order.id;
    insert into public.commerce_audit(actor_id,action,subject_id,details) values(p_actor_id,'admin_course_access_revoked',v_order.id,jsonb_build_object('student_id',p_student_id));
  end if;
  return jsonb_build_object('paid',p_paid,'order_id',v_order.id,'amount_kopecks',v_order.total_kopecks,'paid_at',v_order.paid_at);
end $$;

revoke all on function public.admin_set_student_full_payment(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.admin_set_student_full_payment(uuid,uuid,boolean) to service_role;
