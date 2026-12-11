begin;

create table public.course_payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  price_kopecks integer not null check (price_kopecks > 0),
  status text not null default 'awaiting_confirmation'
    check (status in ('awaiting_confirmation','confirmed','rejected','cancelled')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  check ((reviewed_at is null) = (reviewed_by is null))
);

create unique index course_payment_requests_one_pending_per_student
  on public.course_payment_requests(user_id)
  where status = 'awaiting_confirmation';
create index course_payment_requests_created_at
  on public.course_payment_requests(created_at desc);

alter table public.course_payment_requests enable row level security;
revoke all on public.course_payment_requests from anon, authenticated;
grant all on public.course_payment_requests to service_role;

alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (
    type = any (
      array[
        'homework_approved',
        'homework_rework',
        'homework_mentor_comment',
        'homework_submitted',
        'homework_resubmitted',
        'course_application_submitted',
        'meeting_reminder',
        'course_payment_reported'
      ]::text[]
    )
  );

notify pgrst, 'reload schema';
commit;
