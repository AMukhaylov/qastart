begin;

alter table public.promotion_codes
  add column campaign_name text not null default 'Акция',
  add column discount_type text not null default 'fixed'
    check (discount_type in ('fixed', 'percent')),
  add column discount_percent integer
    check (discount_percent is null or discount_percent between 1 and 99),
  add column starts_at timestamptz not null default now(),
  add column banner_enabled boolean not null default false,
  add column banner_title text not null default '',
  add column banner_subtitle text not null default '',
  add column banner_image_path text,
  add column max_uses integer check (max_uses is null or max_uses > 0),
  add column updated_at timestamptz not null default now();

alter table public.promotion_codes
  add constraint promotion_codes_discount_shape_check
  check (
    (discount_type = 'fixed' and discount_kopecks > 0 and discount_percent is null)
    or (discount_type = 'percent' and discount_percent between 1 and 99)
  );

alter table public.course_payment_requests
  add column promo_code text references public.promotion_codes(code),
  add column discount_kopecks integer not null default 0 check (discount_kopecks >= 0),
  add column total_kopecks integer generated always as (price_kopecks - discount_kopecks) stored,
  add constraint course_payment_requests_discount_check
    check (discount_kopecks < price_kopecks);

create table public.promotion_code_applications (
  promo_code text not null references public.promotion_codes(code),
  user_id uuid not null references auth.users(id) on delete cascade,
  applied_at timestamptz not null default now(),
  primary key (promo_code, user_id)
);

create index promotion_code_applications_user on public.promotion_code_applications(user_id);

create table public.promotion_redemptions (
  id bigint generated always as identity primary key,
  promo_code text not null references public.promotion_codes(code),
  user_id uuid not null references auth.users(id) on delete cascade,
  payment_request_id uuid unique
    references public.course_payment_requests(id) on delete cascade,
  course_order_id uuid unique references public.course_orders(id) on delete cascade,
  discount_kopecks integer not null check (discount_kopecks > 0),
  status text not null default 'reserved' check (status in ('reserved', 'paid', 'released')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(payment_request_id, course_order_id) = 1)
);

create unique index promotion_redemptions_one_use_per_student
  on public.promotion_redemptions(promo_code, user_id)
  where status in ('reserved', 'paid');
create index promotion_redemptions_active_by_code
  on public.promotion_redemptions(promo_code, status);

alter table public.promotion_code_applications enable row level security;
alter table public.promotion_redemptions enable row level security;
revoke all on public.promotion_code_applications, public.promotion_redemptions from anon, authenticated;
grant all on public.promotion_code_applications, public.promotion_redemptions to service_role;
grant usage, select on sequence public.promotion_redemptions_id_seq to service_role;

create unique index promotion_code_applications_one_per_student
  on public.promotion_code_applications(user_id);

insert into public.promotion_codes (
  code, campaign_name, discount_type, discount_kopecks, discount_percent,
  starts_at, expires_at, enabled, banner_enabled, banner_title, banner_subtitle,
  banner_image_path, max_uses
) values (
  'NEWYEAR2027', 'Новогодняя акция', 'fixed', 100000, null,
  now(), '2027-01-01 00:00:00+03', true, true,
  'Новый год — новые возможности!',
  'Арчи приготовил для тебя новогодний подарок 🎁',
  '/images/newyear-archie-hero.webp', null
) on conflict (code) do update set
  campaign_name = excluded.campaign_name,
  discount_type = excluded.discount_type,
  discount_kopecks = excluded.discount_kopecks,
  discount_percent = excluded.discount_percent,
  starts_at = excluded.starts_at,
  expires_at = excluded.expires_at,
  enabled = excluded.enabled,
  banner_enabled = excluded.banner_enabled,
  banner_title = excluded.banner_title,
  banner_subtitle = excluded.banner_subtitle,
  banner_image_path = excluded.banner_image_path,
  max_uses = excluded.max_uses,
  updated_at = now();

create or replace function public.apply_promotion_code(p_user_id uuid, p_code text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_promo public.promotion_codes;
  v_uses integer;
begin
  select * into v_promo from public.promotion_codes
  where code = upper(trim(p_code)) for update;
  if not found or not v_promo.enabled or v_promo.starts_at > now()
    or (v_promo.expires_at is not null and v_promo.expires_at <= now()) then
    raise exception 'Промокод недействителен или срок акции закончился';
  end if;
  select count(*) into v_uses from public.promotion_code_applications
  where promo_code = v_promo.code;
  if v_promo.max_uses is not null and v_uses >= v_promo.max_uses then
    raise exception 'Лимит применений промокода исчерпан';
  end if;
  insert into public.promotion_code_applications(promo_code,user_id)
  values(v_promo.code,p_user_id);
  return true;
end;
$$;
revoke all on function public.apply_promotion_code(uuid,text) from public,anon,authenticated;
grant execute on function public.apply_promotion_code(uuid,text) to service_role;

create or replace function public.create_student_course_payment_request(p_user_id uuid)
returns table (
  id uuid,
  status text,
  price_kopecks integer,
  discount_kopecks integer,
  total_kopecks integer,
  promo_code text,
  created_at timestamptz,
  already_submitted boolean
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.course_payment_requests;
  v_settings public.commerce_settings;
  v_promo public.promotion_codes;
  v_code text;
  v_discount integer := 0;
  v_total integer;
begin
  select * into v_existing
  from public.course_payment_requests
  where user_id = p_user_id and status = 'awaiting_confirmation'
  order by created_at desc
  limit 1;

  if found then
    return query select v_existing.id, v_existing.status, v_existing.price_kopecks,
      v_existing.discount_kopecks, v_existing.total_kopecks, v_existing.promo_code,
      v_existing.created_at, true;
    return;
  end if;

  select * into v_settings from public.commerce_settings where id = true;
  if not found then raise exception 'Настройки курса не найдены'; end if;

  select a.promo_code into v_code
  from public.promotion_code_applications a
  where a.user_id = p_user_id
  order by a.applied_at desc
  limit 1;

  if v_code is not null then
    select * into v_promo
    from public.promotion_codes p
    where p.code = v_code
    for update;

    if found
      and v_promo.enabled
      and v_promo.starts_at <= now()
      and (v_promo.expires_at is null or v_promo.expires_at > now())
    then
      if not exists (
          select 1 from public.promotion_redemptions r
          where r.promo_code = v_code and r.user_id = p_user_id and r.status in ('reserved', 'paid')
        ) then
        v_discount := case
          when v_promo.discount_type = 'percent'
            then floor(v_settings.price_kopecks * v_promo.discount_percent / 100.0)::integer
          else v_promo.discount_kopecks
        end;
        v_discount := least(v_discount, v_settings.price_kopecks - 1);
      else
        v_code := null;
      end if;
    else
      v_code := null;
    end if;
  end if;

  v_total := v_settings.price_kopecks - v_discount;

  insert into public.course_payment_requests (
    user_id, price_kopecks, discount_kopecks, promo_code
  ) values (
    p_user_id, v_settings.price_kopecks, v_discount, v_code
  ) returning * into v_existing;

  if v_code is not null and v_discount > 0 then
    insert into public.promotion_redemptions (
      promo_code, user_id, payment_request_id, discount_kopecks
    ) values (v_code, p_user_id, v_existing.id, v_discount);
  end if;

  return query select v_existing.id, v_existing.status, v_existing.price_kopecks,
    v_existing.discount_kopecks, v_existing.total_kopecks, v_existing.promo_code,
    v_existing.created_at, false;
end;
$$;

revoke all on function public.create_student_course_payment_request(uuid) from public, anon, authenticated;
grant execute on function public.create_student_course_payment_request(uuid) to service_role;

create or replace function public.create_course_order_with_promo(
  p_user_id uuid,
  p_request_id uuid,
  p_format text,
  p_legal_version uuid,
  p_promo_code text default null
)
returns public.course_orders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.course_orders;
  v_settings public.commerce_settings;
  v_legal public.legal_versions;
  v_enrollment public.course_enrollments;
  v_promo public.promotion_codes;
  v_code text := nullif(upper(trim(p_promo_code)), '');
  v_discount integer := 0;
  v_order public.course_orders;
begin
  if p_format not in ('individual', 'group') then raise exception 'Некорректный формат курса'; end if;

  select * into v_existing from public.course_orders
  where user_id = p_user_id and request_id = p_request_id;
  if found then return v_existing; end if;

  select * into v_settings from public.commerce_settings where id = true;
  if not found or not v_settings.payment_enabled then raise exception 'Оплата пока не настроена'; end if;
  select * into v_legal from public.legal_versions where id = p_legal_version and approved_at is not null;
  if not found or v_settings.approved_legal_version is distinct from v_legal.id then
    raise exception 'Условия оплаты обновились. Обнови страницу и ознакомься с ними ещё раз.';
  end if;
  select * into v_enrollment from public.course_enrollments where user_id = p_user_id for update;
  if not found or v_enrollment.kind <> 'trial' or v_enrollment.status <> 'trial' then
    raise exception 'Для аккаунта уже создано зачисление или обучение активировано';
  end if;

  if v_code is not null then
    select * into v_promo from public.promotion_codes where code = v_code for update;
    if not found
      or not v_promo.enabled
      or v_promo.starts_at > now()
      or (v_promo.expires_at is not null and v_promo.expires_at <= now())
      or not exists (
        select 1 from public.promotion_code_applications a
        where a.user_id = p_user_id and a.promo_code = v_code
      )
    then raise exception 'Промокод недействителен'; end if;

    if exists (
        select 1 from public.promotion_redemptions r
        where r.promo_code = v_code and r.user_id = p_user_id and r.status in ('reserved', 'paid')
      )
    then raise exception 'Лимит применений промокода исчерпан'; end if;

    v_discount := case
      when v_promo.discount_type = 'percent'
        then floor(v_settings.price_kopecks * v_promo.discount_percent / 100.0)::integer
      else v_promo.discount_kopecks
    end;
    v_discount := least(v_discount, v_settings.price_kopecks - 1);
  end if;

  insert into public.course_orders (
    user_id, request_id, status, format, price_kopecks, discount_kopecks,
    promo_code, legal_version, terms_accepted_at
  ) values (
    p_user_id, p_request_id, 'awaiting_payment', p_format, v_settings.price_kopecks,
    v_discount, v_code, v_legal.id, now()
  ) returning * into v_order;

  if v_code is not null and v_discount > 0 then
    insert into public.promotion_redemptions (
      promo_code, user_id, course_order_id, payment_request_id, discount_kopecks
    ) values (v_code, p_user_id, v_order.id, null, v_discount);
  end if;
  return v_order;
end;
$$;

revoke all on function public.create_course_order_with_promo(uuid, uuid, text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.create_course_order_with_promo(uuid, uuid, text, uuid, text)
  to service_role;

create or replace function public.sync_promotion_redemption_status()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_resulting_status text;
  v_promo_code text;
  v_discount integer;
begin
  v_resulting_status := case new.status
    when 'confirmed' then 'paid'
    when 'paid' then 'paid'
    when 'rejected' then 'released'
    when 'cancelled' then 'released'
    else null
  end;
  if v_resulting_status is not null then
    update public.promotion_redemptions
    set status = v_resulting_status, updated_at = now()
    where status <> 'released'
      and status is distinct from v_resulting_status
      and case when tg_table_name = 'course_orders'
        then course_order_id = new.id
        else payment_request_id = new.id
      end
    returning promo_code, discount_kopecks into v_promo_code, v_discount;
    if v_resulting_status = 'paid' and v_promo_code is not null and new.reviewed_by is not null then
      insert into public.commerce_audit(actor_id, action, subject_id, details)
      values (
        new.reviewed_by,
        'promotion_payment_confirmed',
        new.id,
        jsonb_build_object(
          'promo_code', v_promo_code,
          'price_kopecks', new.price_kopecks,
          'discount_kopecks', v_discount,
          'total_kopecks', new.price_kopecks - v_discount
        )
      );
    end if;
  end if;
  return new;
end;
$$;

create trigger sync_promotion_redemption_status
after update of status on public.course_payment_requests
for each row execute function public.sync_promotion_redemption_status();
create trigger sync_course_order_promotion_redemption_status
after update of status on public.course_orders
for each row execute function public.sync_promotion_redemption_status();
revoke all on function public.sync_promotion_redemption_status() from public, anon, authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('promotion-assets', 'promotion-assets', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists "Public can view promotion banner images" on storage.objects;
create policy "Public can view promotion banner images"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'promotion-assets');

notify pgrst, 'reload schema';
commit;
