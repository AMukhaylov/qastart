create table if not exists public.free_lesson_events (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null,
  event_type text not null check (event_type in (
    'page_view', 'lesson_started', 'answer', 'lesson_completed', 'registration_click'
  )),
  event_key text null check (event_key is null or length(event_key) <= 100),
  detail text null check (detail is null or length(detail) <= 200),
  utm_source text null check (utm_source is null or length(utm_source) <= 100),
  utm_medium text null check (utm_medium is null or length(utm_medium) <= 100),
  utm_campaign text null check (utm_campaign is null or length(utm_campaign) <= 150),
  created_at timestamptz not null default now()
);

create index if not exists free_lesson_events_created_at_idx
  on public.free_lesson_events (created_at desc);
create index if not exists free_lesson_events_visitor_created_at_idx
  on public.free_lesson_events (visitor_id, created_at desc);
create index if not exists free_lesson_events_type_created_at_idx
  on public.free_lesson_events (event_type, created_at desc);

alter table public.free_lesson_events enable row level security;
revoke all on public.free_lesson_events from anon, authenticated;
grant select, insert on public.free_lesson_events to service_role;

