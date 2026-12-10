-- Keep a single introductory lesson free for new and existing trial enrollments.
update public.commerce_settings
set trial_days = array[1],
    description = 'Первый урок бесплатно после регистрации.',
    updated_at = now()
where id = true;
