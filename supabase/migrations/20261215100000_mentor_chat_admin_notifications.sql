begin;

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
        'course_payment_reported',
        'course_payment_rejected',
        'student_registered',
        'course_payment_confirmed',
        'meeting_booked',
        'meeting_changed',
        'meeting_cancelled',
        'meeting_link_added',
        'mentor_chat_message'
      ]::text[]
    )
  );

notify pgrst, 'reload schema';
commit;
