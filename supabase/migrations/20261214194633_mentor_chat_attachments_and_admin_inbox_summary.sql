alter table public.mentor_messages
  add column if not exists attachments jsonb not null default '[]'::jsonb;

alter table public.mentor_messages
  add constraint mentor_messages_attachments_array
  check (jsonb_typeof(attachments) = 'array');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mentor-chat-attachments',
  'mentor-chat-attachments',
  false,
  12582912,
  array[
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf', 'text/plain', 'text/csv', 'application/rtf',
    'application/json', 'application/xml', 'text/xml',
    'application/zip', 'application/x-zip-compressed',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.admin_mentor_chat_summaries(p_conversation_ids uuid[])
returns table (
  conversation_id uuid,
  latest_message_id uuid,
  latest_sender_role text,
  latest_sender_name text,
  latest_body text,
  latest_created_at timestamptz,
  latest_read_at timestamptz,
  unread_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with selected_messages as (
    select m.*
    from public.mentor_messages m
    where m.conversation_id = any(coalesce(p_conversation_ids, array[]::uuid[]))
  ), latest as (
    select distinct on (m.conversation_id)
      m.conversation_id,
      m.id,
      m.sender_role,
      m.sender_name,
      m.body,
      m.created_at,
      m.read_at
    from selected_messages m
    order by m.conversation_id, m.created_at desc, m.id desc
  ), unread as (
    select m.conversation_id, count(*)::bigint as unread_count
    from selected_messages m
    where m.sender_role <> 'mentor' and m.read_at is null
    group by m.conversation_id
  )
  select
    c.id,
    latest.id,
    latest.sender_role,
    latest.sender_name,
    latest.body,
    latest.created_at,
    latest.read_at,
    coalesce(unread.unread_count, 0)
  from unnest(coalesce(p_conversation_ids, array[]::uuid[])) as c(id)
  left join latest on latest.conversation_id = c.id
  left join unread on unread.conversation_id = c.id;
$$;

revoke all on function public.admin_mentor_chat_summaries(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_mentor_chat_summaries(uuid[]) to service_role;

notify pgrst, 'reload schema';
