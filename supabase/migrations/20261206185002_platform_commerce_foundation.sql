-- Additive foundation only. Activation and integration are separate releases.
-- No profile, lesson progress, homework, group or existing schedule is modified.
begin;

create table public.commerce_settings (
  id boolean primary key default true check (id),
  offer_visible boolean not null default false,
  registration_enabled boolean not null default false,
  trial_enabled boolean not null default true,
  trial_days integer[] not null default '{1}',
  trial_archie_daily_limit integer not null default 5 check (trial_archie_daily_limit between 0 and 100),
  title text not null default 'Попробуй профессию тестировщика за 14 дней с личным наставником.',
  description text not null default 'Первый урок бесплатно после подтверждения электронной почты.',
  benefits text[] not null default array['14 интерактивных уроков','Две индивидуальные встречи по 60 минут','Проверка домашних заданий QA-инженером','Практика: тест-кейсы, баг-репорты, API, Postman и SQL','Поддержка наставника','ИИ-помощник Арчи','Финальная практика и итоговый тест','Сертификат после успешного завершения','Начало в удобный день'],
  price_kopecks integer not null default 500000 check (price_kopecks > 0),
  payment_enabled boolean not null default false,
  qr_path text,
  sbp_url text,
  recipient text not null default '',
  payment_instructions text not null default '',
  approved_legal_version uuid,
  welcome_message text not null default 'Привет! Добро пожаловать в QA Start. Напиши здесь, если нужна помощь с первым уроком или выбором даты начала обучения.',
  updated_at timestamptz not null default now(),
  check (cardinality(trial_days) > 0 and trial_days <@ array[1,2,3,4,5,6,7,8,9,10,11,12,13,14]),
  check (not payment_enabled or (qr_path is not null and length(trim(recipient)) > 0 and length(trim(payment_instructions)) > 0 and approved_legal_version is not null))
);
insert into public.commerce_settings(id) values (true);

create table public.legal_versions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  documents jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  check ((approved_at is null) = (approved_by is null))
);
alter table public.commerce_settings add foreign key (approved_legal_version) references public.legal_versions(id);

create table public.course_enrollments (
  user_id uuid primary key references auth.users(id) on delete cascade,
  kind text not null check (kind in ('legacy','trial','individual','group')),
  status text not null check (status in ('trial','pending_start','active','completed','revoked')),
  starts_at timestamptz,
  ends_at timestamptz,
  access_until timestamptz,
  group_id uuid references public.student_groups(id),
  order_id uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or (starts_at is not null and ends_at > starts_at)),
  check (access_until is null or (starts_at is not null and access_until > starts_at)),
  check (kind in ('legacy','trial') or status not in ('active','completed') or (starts_at is not null and ends_at is not null and access_until is not null))
);
-- Explicit immutable-by-client grandfathering, not a fallback for missing rows.
insert into public.course_enrollments(user_id,kind,status)
select id,'legacy','active' from public.profiles;

create table public.promotion_codes (
  code text primary key check (code = upper(trim(code)) and length(code) between 2 and 40),
  discount_kopecks integer not null check (discount_kopecks > 0),
  expires_at timestamptz,
  enabled boolean not null default false
);

create table public.course_orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  user_id uuid not null references auth.users(id),
  request_id uuid not null,
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment','awaiting_confirmation','paid','rejected','cancelled','refunded')),
  format text not null check (format in ('individual','group')),
  price_kopecks integer not null check (price_kopecks > 0),
  discount_kopecks integer not null default 0 check (discount_kopecks >= 0 and discount_kopecks < price_kopecks),
  total_kopecks integer generated always as (price_kopecks-discount_kopecks) stored,
  promo_code text references public.promotion_codes(code),
  legal_version uuid not null references public.legal_versions(id),
  terms_accepted_at timestamptz not null default now(),
  payment_details text,
  proof_path text,
  bank_reference text,
  receipt_url text,
  admin_comment text,
  created_at timestamptz not null default now(),
  reported_at timestamptz,
  paid_at timestamptz,
  reviewed_by uuid references auth.users(id),
  unique(user_id,request_id),
  check (status <> 'paid' or (paid_at is not null and reviewed_by is not null))
);
create unique index course_orders_one_open on public.course_orders(user_id)
where status in ('awaiting_payment','awaiting_confirmation');
create unique index course_orders_unique_bank_reference on public.course_orders(bank_reference)
where bank_reference is not null;
create index course_orders_user_created on public.course_orders(user_id,created_at desc);
alter table public.course_enrollments add foreign key (order_id) references public.course_orders(id);

create table public.commerce_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id),
  action text not null,
  subject_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.mentor_conversations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.mentor_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.mentor_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id),
  client_request_id uuid not null,
  body text not null check (length(body) between 1 and 10000),
  attachment_path text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(sender_id,client_request_id)
);
create index mentor_messages_conversation_created on public.mentor_messages(conversation_id,created_at,id);

create table public.acquisition_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  application_id uuid,
  contact_type text not null check (contact_type in ('telegram','vk','email')),
  contact text not null,
  source jsonb not null default '{}'::jsonb,
  stage text not null default 'registered' check (stage in ('new','registered','trial_started','trial_completed','in_contact','awaiting_payment','paid','studying','completed','declined')),
  admin_notes text not null default '',
  consent_version uuid references public.legal_versions(id),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- All writes flow through authenticated, validated server actions. Data API
-- clients cannot promote enrollment, change prices, forge senders or approve payment.
do $$
declare t text;
begin
  foreach t in array array['commerce_settings','legal_versions','course_enrollments','promotion_codes','course_orders','commerce_audit','mentor_conversations','mentor_messages','acquisition_profiles'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
grant usage,select on sequence public.course_orders_order_number_seq,public.commerce_audit_id_seq to service_role;
grant select on public.course_enrollments,public.course_orders,public.mentor_conversations,public.mentor_messages to authenticated;
create policy enrollment_owner_read on public.course_enrollments for select to authenticated using (user_id=(select auth.uid()));
create policy order_owner_read on public.course_orders for select to authenticated using (user_id=(select auth.uid()));
create policy conversation_participant_read on public.mentor_conversations for select to authenticated using (student_id=(select auth.uid()) or (select private.has_role(auth.uid(),'admin')));
create policy message_participant_read on public.mentor_messages for select to authenticated using (exists(select 1 from public.mentor_conversations c where c.id=conversation_id and (c.student_id=(select auth.uid()) or (select private.has_role(auth.uid(),'admin')))));

-- Atomic payment confirmation locks both records. A retry is a no-op; a
-- different paid order cannot silently replace an existing enrollment.
create function public.confirm_course_order(p_order_id uuid,p_actor_id uuid)
returns public.course_orders language plpgsql security invoker
set search_path = '' as $$
declare o public.course_orders; e public.course_enrollments;
begin
  if not exists(select 1 from public.user_roles where user_id=p_actor_id and role='admin') then
    raise exception 'Недостаточно прав';
  end if;
  select * into o from public.course_orders where id=p_order_id for update;
  if not found then raise exception 'Заказ не найден'; end if;
  if o.status='paid' then return o; end if;
  if o.status<>'awaiting_confirmation' then raise exception 'Заказ не ожидает подтверждения'; end if;
  select * into e from public.course_enrollments where user_id=o.user_id for update;
  if not found or e.kind<>'trial' or e.status<>'trial' then
    raise exception 'У ученика уже есть зачисление или профиль недоступен';
  end if;
  update public.course_orders set status='paid',paid_at=now(),reviewed_by=p_actor_id where id=o.id returning * into o;
  update public.course_enrollments set kind=o.format,status='pending_start',order_id=o.id,updated_at=now() where user_id=o.user_id;
  insert into public.commerce_audit(actor_id,action,subject_id) values(p_actor_id,'payment_confirmed',o.id);
  return o;
end;
$$;
revoke all on function public.confirm_course_order(uuid,uuid) from public,anon,authenticated;
grant execute on function public.confirm_course_order(uuid,uuid) to service_role;

-- New Auth accounts start in a free trial. This row never enables a paid
-- course; only the service-side admin confirmation RPC can do that.
create or replace function public.initialize_course_enrollment()
returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  insert into public.course_enrollments(user_id,kind,status)
  values(
    new.id,
    case when new.raw_user_meta_data->>'registration_type'='self_service' then 'trial' else 'legacy' end,
    case when new.raw_user_meta_data->>'registration_type'='self_service' then 'trial' else 'active' end
  )
  on conflict(user_id) do nothing;
  insert into public.mentor_conversations(student_id)
  values(new.id)
  on conflict(student_id) do nothing;
  return new;
end;
$$;
drop trigger if exists initialize_course_enrollment on auth.users;
create trigger initialize_course_enrollment after insert on auth.users
for each row execute function public.initialize_course_enrollment();
revoke all on function public.initialize_course_enrollment() from public,anon,authenticated;

create or replace function private.can_access_lesson(p_user_id uuid,p_lesson_day integer)
returns boolean language sql stable security definer
set search_path = '' as $$
  select exists (
    select 1 from public.course_enrollments e
    where e.user_id=p_user_id and e.status<>'revoked' and (
      (e.kind='legacy' and e.status in ('active','completed') and exists (
        select 1 from public.profiles p where p.id=p_user_id and p.course_start_at is not null
          and (now() at time zone 'Europe/Moscow')::date >= (p.course_start_at at time zone 'Europe/Moscow')::date+(p_lesson_day-1)
      )) or
      (e.kind='trial' and e.status='trial' and p_lesson_day=1 and exists (
        select 1 from auth.users u join public.commerce_settings s on s.id=true
        where u.id=p_user_id and u.email_confirmed_at is not null and s.registration_enabled and s.trial_enabled and p_lesson_day=any(s.trial_days)
      )) or
      (e.kind in ('individual','group') and e.status in ('active','completed') and e.starts_at is not null and e.access_until>now()
        and now() >= e.starts_at+((p_lesson_day-1)*interval '1 day'))
    )
  );
$$;
revoke all on function private.can_access_lesson(uuid,integer) from public,anon;
grant execute on function private.can_access_lesson(uuid,integer) to authenticated,service_role;

drop policy if exists "Read lessons available on personal schedule" on public.lessons;
create policy "Read lessons for entitled course day" on public.lessons for select to authenticated using (
  (select private.has_role((select auth.uid()),'admin'::app_role)) or private.can_access_lesson((select auth.uid()),day_number)
);
drop policy if exists "Read blocks of available lessons" on public.lesson_blocks;
create policy "Read blocks for entitled course day" on public.lesson_blocks for select to authenticated using (
  exists(select 1 from public.lessons l where l.id=lesson_id and (
    (select private.has_role((select auth.uid()),'admin'::app_role)) or private.can_access_lesson((select auth.uid()),l.day_number)
  ))
);

notify pgrst,'reload schema';
commit;
