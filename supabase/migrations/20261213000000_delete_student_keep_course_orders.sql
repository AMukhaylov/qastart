begin;

alter table public.course_orders
  alter column user_id drop not null;

alter table public.course_orders
  drop constraint course_orders_user_id_fkey;

alter table public.course_orders
  add constraint course_orders_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

notify pgrst, 'reload schema';
commit;
