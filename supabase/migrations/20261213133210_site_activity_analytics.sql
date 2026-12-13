create table if not exists public.site_activity_events (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null,
  user_id uuid references auth.users(id) on delete set null,
  ip_address inet,
  event_type text not null check (event_type in ('page_view', 'click')),
  page_path text not null check (page_path like '/%' and length(page_path) <= 200),
  action_label text check (action_label is null or length(action_label) <= 120),
  target_path text check (target_path is null or length(target_path) <= 300),
  occurred_at timestamptz not null default now()
);

create index if not exists site_activity_events_occurred_at_idx
  on public.site_activity_events (occurred_at desc);
create index if not exists site_activity_events_visitor_occurred_at_idx
  on public.site_activity_events (visitor_id, occurred_at desc);
create index if not exists site_activity_events_ip_occurred_at_idx
  on public.site_activity_events (ip_address, occurred_at desc);

alter table public.site_activity_events enable row level security;
revoke all on public.site_activity_events from anon, authenticated;
grant select, insert, delete on public.site_activity_events to service_role;

create policy "No direct client access to site activity"
  on public.site_activity_events
  for all
  to anon, authenticated
  using (false)
  with check (false);

notify pgrst, 'reload schema';
