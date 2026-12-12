begin;

-- Preserve the existing group meetings and audience links while allowing an
-- arbitrary number of meetings, cancellation, archive and configurable length.
alter table public.course_meetings
  drop constraint if exists course_meetings_position_check,
  drop constraint if exists course_meetings_position_key;
alter table public.course_meetings
  alter column position set default 1,
  add column if not exists duration_minutes integer not null default 60
    check (duration_minutes between 15 and 240),
  add column if not exists status text not null default 'scheduled'
    check (status in ('scheduled', 'cancelled')),
  add column if not exists archived_at timestamptz;
create index if not exists course_meetings_starts_status_idx
  on public.course_meetings (starts_at) where status = 'scheduled' and archived_at is null;

create table if not exists public.consultation_settings (
  id boolean primary key default true check (id),
  consultations_per_course integer not null default 2 check (consultations_per_course between 0 and 20),
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 240),
  cancellation_notice_hours integer not null default 24 check (cancellation_notice_hours between 0 and 720),
  updated_at timestamptz not null default now()
);
insert into public.consultation_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.consultation_slots (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_closed boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
);
create index if not exists consultation_slots_starts_at_idx on public.consultation_slots(starts_at);
drop trigger if exists consultation_slots_set_updated_at on public.consultation_slots;
create trigger consultation_slots_set_updated_at before update on public.consultation_slots
  for each row execute function public.set_updated_at();

create table if not exists public.individual_consultations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  slot_id uuid not null references public.consultation_slots(id),
  topic text not null default '' check (length(topic) <= 500),
  meeting_url text not null default '' check (length(meeting_url) <= 500),
  status text not null default 'booked' check (status in ('booked', 'completed', 'cancelled', 'no_show')),
  credit_deducted boolean not null default false,
  booked_by uuid references auth.users(id),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists individual_consultations_one_active_booking_per_slot
  on public.individual_consultations(slot_id) where status = 'booked';
create index if not exists individual_consultations_student_status_idx
  on public.individual_consultations(student_id, status, created_at desc);
create index if not exists individual_consultations_slot_idx on public.individual_consultations(slot_id);
drop trigger if exists individual_consultations_set_updated_at on public.individual_consultations;
create trigger individual_consultations_set_updated_at before update on public.individual_consultations
  for each row execute function public.set_updated_at();

create table if not exists public.consultation_audit (
  id bigint generated always as identity primary key,
  consultation_id uuid references public.individual_consultations(id) on delete set null,
  slot_id uuid references public.consultation_slots(id) on delete set null,
  student_id uuid references auth.users(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists consultation_audit_consultation_created_idx
  on public.consultation_audit(consultation_id, created_at desc);

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type = any (array[
    'homework_approved','homework_rework','homework_mentor_comment','homework_submitted',
    'homework_resubmitted','course_application_submitted','meeting_reminder',
    'course_payment_reported','course_payment_rejected','student_registered',
    'course_payment_confirmed','meeting_booked','meeting_changed','meeting_cancelled',
    'meeting_link_added'
  ]::text[])
);

alter table public.consultation_settings enable row level security;
alter table public.consultation_slots enable row level security;
alter table public.individual_consultations enable row level security;
alter table public.consultation_audit enable row level security;
revoke all on public.consultation_settings, public.consultation_slots,
  public.individual_consultations, public.consultation_audit from anon, authenticated;
grant all on public.consultation_settings, public.consultation_slots,
  public.individual_consultations, public.consultation_audit to service_role;
grant usage, select on sequence public.consultation_audit_id_seq to service_role;

-- A private, transactionally locked reservation primitive shared by the
-- student and admin RPCs. It checks the current course enrollment in the DB.
create or replace function private.reserve_consultation_slot(
  p_student_id uuid, p_slot_id uuid, p_topic text, p_actor_id uuid, p_admin boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_slot public.consultation_slots;
  v_enrollment public.course_enrollments;
  v_limit integer;
  v_used integer;
  v_is_paid boolean := false;
  v_id uuid;
begin
  if p_admin then
    if not exists (select 1 from public.user_roles where user_id = p_actor_id and role = 'admin') then
      raise exception 'Недостаточно прав';
    end if;
  elsif p_student_id is distinct from auth.uid() or p_actor_id is distinct from auth.uid() then
    raise exception 'Недостаточно прав';
  end if;

  select * into v_enrollment from public.course_enrollments
    where user_id = p_student_id for update;
  if found and v_enrollment.kind in ('individual', 'group') and v_enrollment.order_id is not null then
    select exists (select 1 from public.course_orders where id = v_enrollment.order_id and status = 'paid') into v_is_paid;
  end if;
  if not v_is_paid then raise exception 'Бронирование доступно после подтверждения оплаты полного курса'; end if;

  select consultations_per_course into v_limit from public.consultation_settings where id = true;
  select count(*) into v_used from public.individual_consultations
    where student_id = p_student_id and (status = 'booked' or credit_deducted);
  if v_used >= coalesce(v_limit, 0) then
    raise exception 'Доступные консультации закончились';
  end if;

  select * into v_slot from public.consultation_slots where id = p_slot_id for update;
  if not found or v_slot.is_closed or v_slot.starts_at <= now() then
    raise exception 'Это время уже недоступно. Пожалуйста, выберите другое';
  end if;
  if exists (select 1 from public.individual_consultations where slot_id = p_slot_id and status = 'booked') then
    raise exception 'Это время уже забронировано. Пожалуйста, выберите другое';
  end if;

  insert into public.individual_consultations(student_id, slot_id, topic, booked_by)
    values (p_student_id, p_slot_id, coalesce(trim(p_topic), ''), p_actor_id)
    returning id into v_id;
  insert into public.consultation_audit(consultation_id, slot_id, student_id, actor_id, action)
    values (v_id, p_slot_id, p_student_id, p_actor_id, 'booked');
  return v_id;
end;
$$;
revoke all on function private.reserve_consultation_slot(uuid, uuid, text, uuid, boolean) from public, anon, authenticated;
grant execute on function private.reserve_consultation_slot(uuid, uuid, text, uuid, boolean) to service_role;

create or replace function public.book_consultation_slot(p_slot_id uuid, p_topic text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Необходима авторизация'; end if;
  return private.reserve_consultation_slot(auth.uid(), p_slot_id, p_topic, auth.uid(), false);
end;
$$;
revoke all on function public.book_consultation_slot(uuid, text) from public, anon;
grant execute on function public.book_consultation_slot(uuid, text) to authenticated;

create or replace function public.admin_book_consultation_slot(
  p_actor_id uuid, p_student_id uuid, p_slot_id uuid, p_topic text default ''
) returns uuid language sql security definer set search_path = '' as $$
  select private.reserve_consultation_slot(p_student_id, p_slot_id, p_topic, p_actor_id, true);
$$;
revoke all on function public.admin_book_consultation_slot(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_book_consultation_slot(uuid, uuid, uuid, text) to service_role;

create or replace function public.cancel_consultation(p_consultation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_booking public.individual_consultations; v_slot public.consultation_slots; v_notice integer;
begin
  if auth.uid() is null then raise exception 'Необходима авторизация'; end if;
  select * into v_booking from public.individual_consultations
    where id = p_consultation_id and student_id = auth.uid() for update;
  if not found or v_booking.status <> 'booked' then raise exception 'Активная запись не найдена'; end if;
  select * into v_slot from public.consultation_slots where id = v_booking.slot_id;
  select cancellation_notice_hours into v_notice from public.consultation_settings where id = true;
  if now() > v_slot.starts_at - make_interval(hours => coalesce(v_notice, 24)) then
    raise exception 'Отменить запись можно не позднее чем за % ч. до встречи', coalesce(v_notice, 24);
  end if;
  update public.individual_consultations set status = 'cancelled', credit_deducted = false,
    cancelled_at = now() where id = v_booking.id;
  insert into public.consultation_audit(consultation_id, slot_id, student_id, actor_id, action)
    values (v_booking.id, v_booking.slot_id, auth.uid(), auth.uid(), 'student_cancelled');
end;
$$;
revoke all on function public.cancel_consultation(uuid) from public, anon;
grant execute on function public.cancel_consultation(uuid) to authenticated;

create or replace function public.reschedule_consultation(p_consultation_id uuid, p_new_slot_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_booking public.individual_consultations; v_old public.consultation_slots;
  v_new public.consultation_slots; v_notice integer;
begin
  if auth.uid() is null then raise exception 'Необходима авторизация'; end if;
  select * into v_booking from public.individual_consultations
    where id = p_consultation_id and student_id = auth.uid() for update;
  if not found or v_booking.status <> 'booked' then raise exception 'Активная запись не найдена'; end if;
  select * into v_old from public.consultation_slots where id = v_booking.slot_id;
  select cancellation_notice_hours into v_notice from public.consultation_settings where id = true;
  if now() > v_old.starts_at - make_interval(hours => coalesce(v_notice, 24)) then
    raise exception 'Перенести запись можно не позднее чем за % ч. до встречи', coalesce(v_notice, 24);
  end if;
  select * into v_new from public.consultation_slots where id = p_new_slot_id for update;
  if not found or v_new.is_closed or v_new.starts_at <= now() then
    raise exception 'Это время уже недоступно. Пожалуйста, выберите другое';
  end if;
  if exists (select 1 from public.individual_consultations where slot_id = p_new_slot_id and status = 'booked') then
    raise exception 'Это время уже забронировано. Пожалуйста, выберите другое';
  end if;
  update public.individual_consultations set slot_id = p_new_slot_id where id = v_booking.id;
  insert into public.consultation_audit(consultation_id, slot_id, student_id, actor_id, action, details)
    values (v_booking.id, p_new_slot_id, auth.uid(), auth.uid(), 'student_rescheduled',
      jsonb_build_object('previous_slot_id', v_booking.slot_id));
end;
$$;
revoke all on function public.reschedule_consultation(uuid, uuid) from public, anon;
grant execute on function public.reschedule_consultation(uuid, uuid) to authenticated;

create or replace function public.admin_update_consultation(
  p_actor_id uuid, p_consultation_id uuid, p_status text, p_slot_id uuid,
  p_meeting_url text, p_charge_no_show boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare v_booking public.individual_consultations; v_slot public.consultation_slots;
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor_id and role = 'admin') then
    raise exception 'Недостаточно прав';
  end if;
  if p_status not in ('booked', 'completed', 'cancelled', 'no_show') then raise exception 'Некорректный статус'; end if;
  if p_meeting_url <> '' and p_meeting_url !~* '^https://' then raise exception 'Ссылка должна начинаться с https://'; end if;
  select * into v_booking from public.individual_consultations where id = p_consultation_id for update;
  if not found then raise exception 'Консультация не найдена'; end if;
  if p_status = 'booked' and p_slot_id is distinct from v_booking.slot_id then
    select * into v_slot from public.consultation_slots where id = p_slot_id for update;
    if not found or v_slot.is_closed or v_slot.starts_at <= now() then raise exception 'Время недоступно'; end if;
    if exists (select 1 from public.individual_consultations where slot_id = p_slot_id and status = 'booked' and id <> p_consultation_id) then
      raise exception 'Это время уже забронировано. Пожалуйста, выберите другое';
    end if;
  end if;
  update public.individual_consultations set status = p_status,
    slot_id = case when p_status = 'booked' then coalesce(p_slot_id, slot_id) else slot_id end,
    meeting_url = coalesce(p_meeting_url, ''),
    credit_deducted = p_status = 'completed' or (p_status = 'no_show' and p_charge_no_show),
    cancelled_at = case when p_status = 'cancelled' then now() else null end
    where id = p_consultation_id;
  insert into public.consultation_audit(consultation_id, slot_id, student_id, actor_id, action, details)
    values (p_consultation_id, coalesce(p_slot_id, v_booking.slot_id), v_booking.student_id,
      p_actor_id, 'admin_' || p_status, jsonb_build_object('credit_deducted', p_status = 'completed' or (p_status = 'no_show' and p_charge_no_show)));
end;
$$;
revoke all on function public.admin_update_consultation(uuid, uuid, text, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_update_consultation(uuid, uuid, text, uuid, text, boolean) to service_role;

create or replace function public.admin_save_course_meeting(
  p_actor_id uuid, p_id uuid, p_title text, p_description text, p_meeting_url text,
  p_recording_url text, p_starts_at timestamptz, p_duration_minutes integer,
  p_is_published boolean, p_group_ids uuid[], p_student_ids uuid[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor_id and role = 'admin') then
    raise exception 'Недостаточно прав';
  end if;
  if length(trim(p_title)) not between 1 and 120 or length(p_description) > 2000
     or p_duration_minutes not between 15 and 240
     or (p_meeting_url <> '' and p_meeting_url !~* '^https://')
     or (p_recording_url <> '' and p_recording_url !~* '^https://') then
    raise exception 'Проверьте название, продолжительность и ссылки';
  end if;
  if p_id is null then
    insert into public.course_meetings(position, title, description, meeting_url, recording_url,
      starts_at, duration_minutes, is_published, status)
    values ((select coalesce(max(position), 0) + 1 from public.course_meetings), trim(p_title),
      trim(p_description), trim(p_meeting_url), nullif(trim(p_recording_url), ''), p_starts_at,
      p_duration_minutes, p_is_published, 'scheduled') returning id into v_id;
  else
    update public.course_meetings set title = trim(p_title), description = trim(p_description),
      meeting_url = trim(p_meeting_url), recording_url = nullif(trim(p_recording_url), ''),
      starts_at = p_starts_at, duration_minutes = p_duration_minutes,
      is_published = p_is_published, status = 'scheduled', archived_at = null
      where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Встреча не найдена'; end if;
  end if;
  delete from public.meeting_groups where meeting_id = v_id;
  delete from public.meeting_students where meeting_id = v_id;
  insert into public.meeting_groups(meeting_id, group_id)
    select v_id, unnest(coalesce(p_group_ids, '{}'::uuid[]));
  insert into public.meeting_students(meeting_id, student_id)
    select v_id, unnest(coalesce(p_student_ids, '{}'::uuid[]));
  return v_id;
end;
$$;
revoke all on function public.admin_save_course_meeting(uuid, uuid, text, text, text, text, timestamptz, integer, boolean, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.admin_save_course_meeting(uuid, uuid, text, text, text, text, timestamptz, integer, boolean, uuid[], uuid[]) to service_role;

create or replace function public.admin_set_consultation_slot(
  p_actor_id uuid, p_slot_id uuid, p_starts_at timestamptz, p_ends_at timestamptz, p_is_closed boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare v_slot public.consultation_slots;
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor_id and role = 'admin') then
    raise exception 'Недостаточно прав';
  end if;
  select * into v_slot from public.consultation_slots where id = p_slot_id for update;
  if not found then raise exception 'Слот не найден'; end if;
  if exists (select 1 from public.individual_consultations where slot_id = p_slot_id and status = 'booked') then
    raise exception 'Забронированный слот нельзя изменить или закрыть';
  end if;
  if p_starts_at <= now() or p_ends_at <= p_starts_at then raise exception 'Нельзя создать слот в прошлом'; end if;
  update public.consultation_slots set starts_at = p_starts_at, ends_at = p_ends_at,
    is_closed = p_is_closed where id = p_slot_id;
end;
$$;
revoke all on function public.admin_set_consultation_slot(uuid, uuid, timestamptz, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_consultation_slot(uuid, uuid, timestamptz, timestamptz, boolean) to service_role;

create or replace function public.admin_archive_course_meeting(p_actor_id uuid, p_meeting_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor_id and role = 'admin') then
    raise exception 'Недостаточно прав';
  end if;
  update public.course_meetings set archived_at = now(), is_published = false
    where id = p_meeting_id;
  if not found then raise exception 'Встреча не найдена'; end if;
end;
$$;
revoke all on function public.admin_archive_course_meeting(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_archive_course_meeting(uuid, uuid) to service_role;

-- Support unlimited group sessions without rewriting any existing meeting.
notify pgrst, 'reload schema';
commit;
