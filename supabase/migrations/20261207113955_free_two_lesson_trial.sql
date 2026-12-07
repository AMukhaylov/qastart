-- Give the self-service free trial the first two lessons and allow MAX contacts.
begin;
alter table public.acquisition_profiles
  drop constraint if exists acquisition_profiles_contact_type_check;
alter table public.acquisition_profiles
  add constraint acquisition_profiles_contact_type_check
  check (contact_type in ('telegram', 'vk', 'email', 'max'));

update public.commerce_settings
set trial_days = array[1, 2],
    description = 'Первые два урока бесплатно после регистрации.',
    updated_at = now()
where id = true;

create or replace function private.can_access_lesson(p_user_id uuid,p_lesson_day integer)
returns boolean language sql stable security definer
set search_path = '' as $$
  select exists (
    select 1 from public.course_enrollments e
    where e.user_id=p_user_id and e.status<>'revoked' and (
      (e.kind='legacy' and e.status in ('active','completed') and exists (
        select 1 from public.profiles p where p.id=p_user_id and p.course_start_at is not null
          and (now() at time zone 'Europe/Moscow')::date >= (p.course_start_at at time zone 'Europe/Moscow')::date+(p_lesson_day-1)
      )) or
      (e.kind='trial' and e.status='trial' and exists (
        select 1 from auth.users u join public.commerce_settings s on s.id=true
        where u.id=p_user_id and u.email_confirmed_at is not null and s.registration_enabled and s.trial_enabled and p_lesson_day=any(s.trial_days)
      )) or
      (e.kind in ('individual','group') and e.status in ('active','completed') and e.starts_at is not null and e.access_until>now()
        and now() >= e.starts_at+((p_lesson_day-1)*interval '1 day'))
    )
  );
$$;
revoke all on function private.can_access_lesson(uuid,integer) from public,anon;
grant execute on function private.can_access_lesson(uuid,integer) to authenticated,service_role;

commit;
