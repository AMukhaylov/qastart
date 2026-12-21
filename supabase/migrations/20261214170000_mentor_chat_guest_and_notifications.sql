alter table public.mentor_conversations
  alter column student_id drop not null,
  add column if not exists guest_token_hash text,
  add column if not exists guest_name text,
  add column if not exists guest_email text,
  add column if not exists archived_at timestamptz,
  add column if not exists last_message_at timestamptz;

alter table public.mentor_conversations
  add constraint mentor_conversations_identity_check
  check ((student_id is not null and guest_token_hash is null) or
         (student_id is null and guest_token_hash is not null));
create unique index if not exists mentor_conversations_guest_token_hash
  on public.mentor_conversations(guest_token_hash) where guest_token_hash is not null;

alter table public.mentor_messages
  alter column sender_id drop not null,
  add column if not exists sender_role text not null default 'student'
    check (sender_role in ('guest','student','mentor')),
  add column if not exists sender_name text;

update public.mentor_messages m
set sender_role = case when exists (
  select 1 from public.user_roles r where r.user_id=m.sender_id and r.role='admin'
) then 'mentor' else 'student' end;

create unique index if not exists mentor_messages_conversation_request_id
  on public.mentor_messages(conversation_id, client_request_id);
create index if not exists mentor_messages_unread_by_conversation
  on public.mentor_messages(conversation_id, sender_role, created_at)
  where read_at is null;
create index if not exists mentor_conversations_last_message
  on public.mentor_conversations(last_message_at desc nulls last);
update public.mentor_conversations c
set last_message_at = m.last_message_at
from (
  select conversation_id, max(created_at) as last_message_at
  from public.mentor_messages group by conversation_id
) m
where c.id=m.conversation_id and c.last_message_at is null;

create table if not exists public.chat_email_outbox (
  id uuid primary key default gen_random_uuid(),
  group_key text not null,
  conversation_id uuid not null references public.mentor_conversations(id) on delete cascade,
  recipient_kind text not null check (recipient_kind in ('admin','guest','student')),
  recipient_email text not null,
  sender_name text not null,
  message_preview text not null,
  message_count integer not null default 1,
  available_at timestamptz not null default now() + interval '30 seconds',
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists chat_email_outbox_pending_group
  on public.chat_email_outbox(group_key) where status='pending';
create index if not exists chat_email_outbox_due
  on public.chat_email_outbox(available_at) where status='pending';
alter table public.chat_email_outbox enable row level security;
revoke all on public.chat_email_outbox from anon, authenticated;
grant all on public.chat_email_outbox to service_role;

drop policy if exists conversation_participant_read on public.mentor_conversations;
create policy conversation_participant_read on public.mentor_conversations
  for select to authenticated
  using (student_id=(select auth.uid()) or (select private.has_role(auth.uid(),'admin')));
drop policy if exists message_participant_read on public.mentor_messages;
create policy message_participant_read on public.mentor_messages
  for select to authenticated
  using (exists(select 1 from public.mentor_conversations c
    where c.id=conversation_id and
    (c.student_id=(select auth.uid()) or (select private.has_role(auth.uid(),'admin')))));

do $$ begin
  alter publication supabase_realtime add table public.mentor_messages;
exception when duplicate_object then null;
end $$;

