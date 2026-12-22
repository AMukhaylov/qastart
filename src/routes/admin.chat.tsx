import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import {
  Archive,
  ArrowLeft,
  LoaderCircle,
  MessageCircle,
  Paperclip,
  Search,
  Send,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  archiveMentorConversation,
  listAdminMentorConversations,
  listMentorConversationMessages,
  markMentorConversationRead,
  replyToMentorConversation,
} from "@/server/mentor-chat.functions";
import { MentorChatAttachmentList } from "@/components/mentor-chat-attachment-list";
import {
  CHAT_ATTACHMENT_ACCEPT,
  uploadMentorChatFiles,
  validateChatFiles,
  type ChatAttachmentView,
} from "@/lib/mentor-chat-attachments";

export const Route = createFileRoute("/admin/chat")({
  validateSearch: z.object({ conversation: z.string().uuid().optional() }),
  component: AdminMentorChat,
});

type Conversation = Awaited<
  ReturnType<typeof listAdminMentorConversations>
>["conversations"][number];
type Message = Omit<
  Awaited<ReturnType<typeof listMentorConversationMessages>>["messages"][number],
  "attachments"
> & { attachments: ChatAttachmentView[] };

function formatTime(value: string | null | undefined) {
  if (!value) return "Нет сообщений";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDay(value: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

function AdminMentorChat() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const { conversation: queryConversation } = Route.useSearch();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(queryConversation ?? null);
  const [search, setSearch] = useState("");
  const [userType, setUserType] = useState<"guest" | "student">("guest");
  const [statusFilter, setStatusFilter] = useState<"active" | "unread" | "archived">("active");
  const [draft, setDraft] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [mobile, setMobile] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const token = session?.access_token;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => setSelectedId(queryConversation ?? null), [queryConversation]);

  useEffect(() => {
    if (!queryConversation) return;
    const linkedConversation = conversations.find((item) => item.id === queryConversation);
    if (linkedConversation) setUserType(linkedConversation.student_id ? "student" : "guest");
  }, [conversations, queryConversation]);

  const loadList = useCallback(
    async (quiet = false) => {
      if (!token) return;
      if (!quiet) setLoadingList(true);
      try {
        const result = await listAdminMentorConversations({ data: { accessToken: token } });
        setConversations(result.conversations);
        setErrorText("");
      } catch (error) {
        setErrorText(
          error instanceof Error ? error.message : "Не удалось загрузить список диалогов.",
        );
      } finally {
        setLoadingList(false);
      }
    },
    [token],
  );

  const loadMessages = useCallback(
    async (id: string, quiet = false) => {
      if (!token) return;
      if (!quiet) setLoadingMessages(true);
      try {
        const result = await listMentorConversationMessages({
          data: { accessToken: token, conversationId: id },
        });
        setMessages(result.messages as Message[]);
      } catch (error) {
        if (!quiet)
          setErrorText(error instanceof Error ? error.message : "Не удалось загрузить переписку.");
      } finally {
        setLoadingMessages(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadList();
    const timer = window.setInterval(() => void loadList(true), 7000);
    return () => window.clearInterval(timer);
  }, [loadList]);

  const visibleConversations = useMemo(
    () =>
      conversations.filter((item) => {
        if (statusFilter === "active" && item.archived_at) return false;
        if (statusFilter === "archived" && !item.archived_at) return false;
        if (statusFilter === "unread" && item.unreadCount === 0) return false;
        if (userType === "guest" && item.student_id) return false;
        if (userType === "student" && !item.student_id) return false;
        const text =
          `${item.profile?.full_name ?? item.guest_name ?? "Гость"} ${item.profile?.login ?? ""} ${item.guest_email ?? ""}`.toLowerCase();
        return !search.trim() || text.includes(search.trim().toLowerCase());
      }),
    [conversations, statusFilter, userType, search],
  );

  const activeConversation =
    visibleConversations.find((item) => item.id === selectedId) ??
    (!mobile ? (visibleConversations[0] ?? null) : null);
  const activeConversationId = activeConversation?.id;
  const selectedTypeUnreadCount = conversations
    .filter((item) => (userType === "student" ? Boolean(item.student_id) : !item.student_id))
    .reduce((sum, item) => sum + item.unreadCount, 0);

  useEffect(() => {
    if (!token || !activeConversationId) {
      setMessages([]);
      return;
    }
    setSelectedId(activeConversationId);
    void loadMessages(activeConversationId);
    void markMentorConversationRead({
      data: { accessToken: token, conversationId: activeConversationId },
    })
      .then(() => loadList(true))
      .catch((error) => console.error("Не удалось отметить чат прочитанным", error));
  }, [token, activeConversationId, loadMessages, loadList]);

  useEffect(() => {
    if (!token) return;
    const channel = supabase
      .channel("admin-mentor-chat-inbox")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mentor_messages" },
        (payload) => {
          void loadList(true);
          const row = (payload.new ?? payload.old) as { conversation_id?: string };
          if (row.conversation_id && row.conversation_id === activeConversation?.id)
            void loadMessages(row.conversation_id, true);
        },
      )
      .subscribe();
    return () => void supabase.removeChannel(channel);
  }, [token, activeConversation?.id, loadList, loadMessages]);

  useEffect(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), [messages]);

  function chooseConversation(item: Conversation) {
    setSelectedId(item.id);
    void navigate({ to: "/admin/chat", search: { conversation: item.id } });
  }

  function chooseUserType(type: "guest" | "student") {
    setUserType(type);
    setSelectedId(null);
    setMessages([]);
    if (queryConversation) void navigate({ to: "/admin/chat", search: {} });
  }

  async function sendReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !activeConversation || (!draft.trim() && !pendingFiles.length) || sending) return;
    const body = draft.trim();
    setSending(true);
    setErrorText("");
    try {
      let attachments: { path: string; name: string; type: string; size: number }[] = [];
      if (pendingFiles.length) {
        const uploaded = await uploadMentorChatFiles(pendingFiles, { accessToken: token });
        attachments = uploaded.attachments;
      }
      await replyToMentorConversation({
        data: {
          accessToken: token,
          conversationId: activeConversation.id,
          body,
          attachments,
          requestId: crypto.randomUUID(),
        },
      });
      setDraft("");
      setPendingFiles([]);
      await Promise.all([loadMessages(activeConversation.id, true), loadList(true)]);
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Не удалось отправить ответ.");
    } finally {
      setSending(false);
    }
  }

  async function archiveConversation() {
    if (!token || !activeConversation) return;
    try {
      await archiveMentorConversation({
        data: { accessToken: token, conversationId: activeConversation.id },
      });
      setSelectedId(null);
      void navigate({ to: "/admin/chat", search: {} });
      await loadList();
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Не удалось архивировать диалог.");
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-primary">Поддержка</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">
            Чаты поддержки
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Отдельные переписки посетителей сайта и учеников
          </p>
        </div>
        <span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary">
          {selectedTypeUnreadCount} непрочитанных в этом разделе
        </span>
      </header>

      <div className="grid min-h-[min(74vh,760px)] overflow-hidden rounded-3xl border border-primary/15 bg-card shadow-[var(--shadow-soft)] md:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]">
        <aside
          className={`${mobile && activeConversation ? "hidden" : "flex"} min-h-0 flex-col border-b border-border md:flex md:border-b-0 md:border-r`}
        >
          <div className="space-y-3 border-b border-border p-4">
            <label className="relative block">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Поиск по имени, логину, email"
                className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-primary"
              />
            </label>
            <div className="grid grid-cols-2 gap-2" aria-label="Тип переписки">
              <button
                type="button"
                aria-pressed={userType === "guest"}
                onClick={() => chooseUserType("guest")}
                className={`h-9 min-w-0 rounded-lg border px-2 text-xs font-semibold transition ${userType === "guest" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}
              >
                Посетители
              </button>
              <button
                type="button"
                aria-pressed={userType === "student"}
                onClick={() => chooseUserType("student")}
                className={`h-9 min-w-0 rounded-lg border px-2 text-xs font-semibold transition ${userType === "student" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}
              >
                Ученики
              </button>
            </div>
            <div>
              <select
                aria-label="Состояние диалога"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
                className="h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-xs"
              >
                <option value="active">Активные</option>
                <option value="unread">Непрочитанные</option>
                <option value="archived">Архив</option>
              </select>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {loadingList && !conversations.length && (
              <div className="flex justify-center p-8">
                <LoaderCircle className="size-5 animate-spin text-primary" />
              </div>
            )}
            {!loadingList && !visibleConversations.length && (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                {statusFilter === "unread" ? "Непрочитанных диалогов нет." : "Диалоги не найдены."}
              </p>
            )}
            {visibleConversations.map((item) => {
              const title =
                item.profile?.full_name?.trim() ||
                item.guest_name?.trim() ||
                item.profile?.login ||
                "Гость";
              const selected = item.id === activeConversation?.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => chooseConversation(item)}
                  className={`mb-1 w-full rounded-2xl p-3 text-left transition ${selected ? "bg-primary-soft" : "hover:bg-muted/70"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-bold">{title}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatTime(item.last_message_at ?? item.latestMessage?.created_at)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted-foreground">
                      {item.profile?.login ??
                        item.guest_email ??
                        (item.student_id ? "Ученик" : "Гость")}
                    </span>
                    {item.unreadCount > 0 && (
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                        {item.unreadCount > 9 ? "9+" : item.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                    {item.latestMessage?.body ?? "Пока нет сообщений"}
                  </p>
                  <span className="mt-2 inline-flex rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                    {item.student_id ? "Студент" : "Гость"}
                    {item.archived_at ? " · Архив" : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <section
          className={`${mobile && !activeConversation ? "hidden" : "flex"} min-h-[65vh] min-w-0 flex-col md:flex`}
        >
          {!activeConversation ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <MessageCircle className="size-7" />
              </span>
              <p className="mt-4 font-semibold text-foreground">Выбери диалог</p>
              <p className="mt-1 text-sm">Переписка появится здесь</p>
            </div>
          ) : (
            <>
              <header className="flex items-center justify-between gap-3 border-b border-border p-4">
                <div className="flex min-w-0 items-center gap-3">
                  {mobile && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Назад к списку"
                      onClick={() => {
                        setSelectedId(null);
                        void navigate({ to: "/admin/chat", search: {} });
                      }}
                    >
                      <ArrowLeft className="size-4" />
                    </Button>
                  )}
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                    <UserRound className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-bold">
                      {activeConversation.profile?.full_name ||
                        activeConversation.guest_name ||
                        activeConversation.profile?.login ||
                        "Гость"}
                    </h2>
                    <p className="truncate text-xs text-muted-foreground">
                      {activeConversation.student_id
                        ? `Студент · ${activeConversation.profile?.login ?? "логин не указан"}`
                        : `Гость${activeConversation.guest_email ? ` · ${activeConversation.guest_email}` : ""}`}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {activeConversation.student_id && (
                    <Button variant="outline" size="sm" asChild>
                      <Link
                        to="/admin/students"
                        search={{ studentId: activeConversation.student_id }}
                      >
                        Карточка студента
                      </Link>
                    </Button>
                  )}
                  {!activeConversation.archived_at && (
                    <Button
                      variant="ghost"
                      size="icon"
                      title="В архив"
                      aria-label="Архивировать диалог"
                      onClick={() => void archiveConversation()}
                    >
                      <Archive className="size-4" />
                    </Button>
                  )}
                </div>
              </header>
              <div className="flex-1 space-y-4 overflow-y-auto bg-background/60 p-4 sm:p-6">
                {loadingMessages && !messages.length && (
                  <div className="flex justify-center py-10">
                    <LoaderCircle className="size-5 animate-spin text-primary" />
                  </div>
                )}
                {messages.map((message, index) => {
                  const previous = messages[index - 1];
                  const showDay =
                    !previous ||
                    new Date(previous.created_at).toDateString() !==
                      new Date(message.created_at).toDateString();
                  return (
                    <div key={message.id}>
                      {showDay && (
                        <p className="mb-3 text-center text-xs text-muted-foreground">
                          {formatDay(message.created_at)}
                        </p>
                      )}
                      <div
                        className={`max-w-[85%] ${message.sender_role === "mentor" ? "ml-auto" : "mr-auto"}`}
                      >
                        <div
                          className={`rounded-2xl px-4 py-3 text-sm leading-6 ${message.sender_role === "mentor" ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-primary/10 bg-card"}`}
                        >
                          {message.body}
                          <MentorChatAttachmentList attachments={message.attachments ?? []} />
                        </div>
                        <p
                          className={`mt-1 text-[11px] text-muted-foreground ${message.sender_role === "mentor" ? "text-right" : "text-left"}`}
                        >
                          {message.sender_name ||
                            (message.sender_role === "mentor" ? "Наставник" : "Ученик")}{" "}
                          · {formatTime(message.created_at)}
                          {message.read_at && message.sender_role === "mentor"
                            ? " · прочитано"
                            : ""}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {!messages.length && !loadingMessages && (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Начните переписку сообщением для пользователя.
                  </p>
                )}
                <div ref={bottomRef} />
              </div>
              {errorText && (
                <p
                  role="alert"
                  className="mx-4 mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {errorText}
                </p>
              )}
              {pendingFiles.length > 0 && (
                <div className="flex flex-wrap gap-2 border-t border-border bg-card px-3 py-2 sm:px-4">
                  {pendingFiles.map((file, index) => (
                    <span
                      key={`${file.name}-${index}`}
                      className="flex max-w-full items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-xs text-foreground"
                    >
                      <Paperclip className="size-3 shrink-0 text-primary" />
                      <span className="max-w-40 truncate">{file.name}</span>
                      <button
                        type="button"
                        className="ml-1 rounded-full p-0.5 hover:bg-primary/10"
                        aria-label={`Убрать ${file.name}`}
                        onClick={() =>
                          setPendingFiles((current) =>
                            current.filter((_, fileIndex) => fileIndex !== index),
                          )
                        }
                      >
                        <span aria-hidden="true">×</span>
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <form
                onSubmit={(event) => void sendReply(event)}
                className="flex items-end gap-2 border-t border-border bg-card p-3 sm:p-4"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={CHAT_ATTACHMENT_ACCEPT}
                  className="hidden"
                  onChange={(event) => {
                    const added = Array.from(event.currentTarget.files ?? []);
                    const error = validateChatFiles(added, pendingFiles);
                    if (error) setErrorText(error);
                    else {
                      setErrorText("");
                      setPendingFiles((current) => [...current, ...added]);
                    }
                    event.currentTarget.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={sending || Boolean(activeConversation.archived_at)}
                  aria-label="Добавить вложения"
                  title="Добавить изображения или файлы"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip className="size-4" />
                </Button>
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={4000}
                  rows={2}
                  placeholder={
                    activeConversation.archived_at
                      ? "Диалог в архиве — отправка ответа недоступна"
                      : "Написать ответ…"
                  }
                  disabled={Boolean(activeConversation.archived_at) || sending}
                  className="min-h-11 min-w-0 flex-1 resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary disabled:opacity-60"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={
                    (!draft.trim() && !pendingFiles.length) ||
                    sending ||
                    Boolean(activeConversation.archived_at)
                  }
                  aria-label="Отправить ответ"
                >
                  <Send className="size-4" />
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
      {errorText && !activeConversation && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorText}
        </p>
      )}
    </div>
  );
}
