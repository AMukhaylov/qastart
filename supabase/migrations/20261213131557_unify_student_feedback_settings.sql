alter table public.lesson_feedback_course_settings
  add column if not exists allow_feedback_skip_by_default boolean not null default false;

-- Preserve the strictest existing cohort rules as one course-wide policy.
update public.lesson_feedback_course_settings as settings
set required_by_default = coalesce(
      (select bool_or(group_settings.lesson_feedback_required) from public.student_groups as group_settings),
      settings.required_by_default
    ),
    course_feedback_required_by_default = coalesce(
      (select bool_or(group_settings.course_feedback_required) from public.student_groups as group_settings),
      settings.course_feedback_required_by_default
    ),
    allow_feedback_skip_by_default = coalesce(
      (select bool_or(group_settings.allow_feedback_skip and group_settings.lesson_feedback_required) from public.student_groups as group_settings),
      false
    )
where settings.id = true;

notify pgrst, 'reload schema';
