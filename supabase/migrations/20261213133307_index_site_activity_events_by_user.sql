create index if not exists site_activity_events_user_occurred_at_idx
  on public.site_activity_events (user_id, occurred_at desc);
