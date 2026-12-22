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
    'archie_question',
    'promotion_shown',
    'promotion_claimed'
  ));
