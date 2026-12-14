from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def test_guest_chat_uses_hashed_secret_and_server_only_writes():
    migration = (ROOT / "supabase/migrations/20261214170000_mentor_chat_guest_and_notifications.sql").read_text(encoding="utf-8")
    backend = (ROOT / "src/server/mentor-chat.functions.ts").read_text(encoding="utf-8")

    assert "guest_token_hash text" in migration
    assert "enable row level security" in migration
    assert "revoke all on public.chat_email_outbox from anon, authenticated" in migration
    assert "grant all on public.chat_email_outbox to service_role" in migration
    assert "crypto.subtle.digest(\"SHA-256\"" in backend
    assert "guestTokenSchema = z.string().min(40).max(100)" in backend
    assert "Нет доступа к этому диалогу." in backend


def test_chat_messages_are_validated_rate_limited_and_idempotent():
    backend = (ROOT / "src/server/mentor-chat.functions.ts").read_text(encoding="utf-8")
    migration = (ROOT / "supabase/migrations/20261214170000_mentor_chat_guest_and_notifications.sql").read_text(encoding="utf-8")

    assert "body: z.string().min(1).max(4000)" in backend
    assert "(recent?.length ?? 0) >= 10" in backend
    assert "1500" in backend
    assert "create unique index if not exists mentor_messages_conversation_request_id" in migration
    assert ".eq(\"client_request_id\", data.requestId)" in backend


def test_admin_inbox_and_student_widget_are_separate_from_archie():
    root = (ROOT / "src/routes/__root.tsx").read_text(encoding="utf-8")
    widget = (ROOT / "src/components/mentor-chat-widget.tsx").read_text(encoding="utf-8")
    admin = (ROOT / "src/routes/admin.chat.tsx").read_text(encoding="utf-8")
    nav = (ROOT / "src/routes/admin.tsx").read_text(encoding="utf-8")

    assert "<MentorChatWidget />" in root
    assert "aria-label=\"Чат с наставником\"" in widget
    assert "CHANNEL_ERROR" in widget
    assert "setInterval(() => void refresh(true), 6000)" in widget
    assert "Непрочитанные" in admin
    assert "Архив" in admin
    assert 'label: "Чат"' in nav
    assert "online" not in widget.lower()


def test_chat_emails_are_grouped_retried_and_sent_through_existing_resend_setup():
    backend = (ROOT / "src/server/mentor-chat.functions.ts").read_text(encoding="utf-8")
    migration = (ROOT / "supabase/migrations/20261214170000_mentor_chat_guest_and_notifications.sql").read_text(encoding="utf-8")

    assert "chat_email_outbox_pending_group" in migration
    assert "available_at" in migration
    assert "attempts >= 5" in backend
    assert "idempotencyKey: `mentor-chat/${item.id}`" in backend
    assert '"qastart.school@yandex.ru"' in backend
    assert "new Resend(apiKey).emails.send" in backend
    assert 'kind: conversation.student_id ? "student" : "guest"' in backend
