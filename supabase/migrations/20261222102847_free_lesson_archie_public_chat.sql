alter table public.free_lesson_events
  drop constraint if exists free_lesson_events_event_type_check;

alter table public.free_lesson_events
  add constraint free_lesson_events_event_type_check
  check (event_type in (
    'page_view',
    'lesson_started',
    'answer',
    'lesson_completed',
    'registration_click',
    'archie_question'
  ));

create or replace function public.reserve_free_lesson_archie_question(
  p_visitor_id uuid,
  p_limit integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent_count integer;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Free lesson Archie reservations require the trusted server role';
  end if;
  if p_visitor_id is null or p_limit is null or p_limit < 1 or p_limit > 60 then
    raise exception 'Invalid free lesson Archie reservation parameters';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('free-lesson-archie:' || p_visitor_id::text, 0)
  );

  select count(*)::integer into v_recent_count
  from public.free_lesson_events
  where visitor_id = p_visitor_id
    and event_type = 'archie_question'
    and created_at >= pg_catalog.clock_timestamp() - interval '60 seconds';

  if v_recent_count >= p_limit then
    return false;
  end if;

  insert into public.free_lesson_events (visitor_id, event_type)
  values (p_visitor_id, 'archie_question');

  return true;
end;
$$;

revoke all on function public.reserve_free_lesson_archie_question(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.reserve_free_lesson_archie_question(uuid, integer)
  to service_role;

notify pgrst, 'reload schema';
