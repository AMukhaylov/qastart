-- Keep the lesson progress trigger aligned with the course schedule used by
-- the server actions and lesson access policies (trial, legacy and paid).
create or replace function public.enforce_individual_lesson_schedule()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  lesson_day integer;
begin
  if new.completed is not true then return new; end if;
  if tg_op = 'UPDATE' and old.completed is true then
    new.completed_at := old.completed_at;
    return new;
  end if;

  select day_number into lesson_day from public.lessons where id = new.lesson_id;
  if lesson_day is null then raise exception 'Lesson not found'; end if;
  if not exists (select 1 from public.user_roles where user_id = new.user_id and role = 'admin')
     and not private.can_access_lesson(new.user_id, lesson_day) then
    raise exception 'Lesson is not yet available on the individual course schedule';
  end if;
  new.completed_at := now();
  return new;
end;
$$;
