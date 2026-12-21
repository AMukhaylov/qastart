begin;

alter table public.consultation_settings
  alter column consultations_per_course set default 1;

update public.consultation_settings
set consultations_per_course = 1,
    updated_at = now()
where id = true;

commit;
