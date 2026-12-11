create index if not exists profiles_archived_by_idx
  on public.profiles(archived_by);

create index if not exists profiles_archived_by_group_id_idx
  on public.profiles(archived_by_group_id);

create index if not exists course_orders_access_revoked_by_idx
  on public.course_orders(access_revoked_by);

create index if not exists student_groups_archived_by_idx
  on public.student_groups(archived_by);
