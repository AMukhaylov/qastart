import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { LoaderCircle, MessageCircle, MessageSquare, Paperclip, Send, X } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  loadMentorConversation,
  markMentorConversationRead,
  sendMentorChatMessage,
} from "@/server/mentor-chat.functions";
import { MentorChatAttachmentList } from "@/components/mentor-chat-attachment-list";
import {
  CHAT_ATTACHMENT_ACCEPT,
  uploadMentorChatFiles,
  validateChatFiles,
  type ChatAttachmentView,
} from "@/lib/mentor-chat-attachments";
import { readCookieChoice } from "@/lib/cookie-consent";

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  sender_role: "guest" | "student" | "mentor";
  sender_name: string | null;
  body: string;
  attachments: ChatAttachmentView[];
  created_at: string;
  read_at: string | null;
  client_request_id: string;
};

const GUEST_TOKEN_KEY = "qastart:mentor-chat:guest-token";
const GUEST_NAME_KEY = "qastart:mentor-chat:guest-name";
const GUEST_EMAIL_KEY = "qastart:mentor-chat:guest-email";

function makeGuestToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(
    new Date(value),
  );
}

export function MentorChatWidget({ embedded = false }: { embedded?: boolean } = {}) {
  const { session, user, loading, isAdmin } = useAuth();
  const location = useLocation();
  const [guestToken, setGuestToken] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasSentFirstMessage, setHasSentFirstMessage] = useState(false);
  const [draft, setDraft] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [cookieBannerVisible, setCookieBannerVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [connectionLost, setConnectionLost] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestInFlight = useRef(false);

  useEffect(() => {
    let token = window.localStorage.getItem(GUEST_TOKEN_KEY);
    if (!token) {
      token = makeGuestToken();
      window.localStorage.setItem(GUEST_TOKEN_KEY, token);
    }
    setGuestToken(token);
    setGuestName(window.localStorage.getItem(GUEST_NAME_KEY) ?? "");
    setGuestEmail(window.localStorage.getItem(GUEST_EMAIL_KEY) ?? "");
  }, []);

  useEffect(() => {
    const openChat = () => setPanelOpen(true);
    window.addEventListener("qastart:open-mentor-chat", openChat);
    return () => window.removeEventListener("qastart:open-mentor-chat", openChat);
  }, []);
  useEffect(() => {
    const syncBannerVisibility = (event: Event) =>
      setCookieBannerVisible((event as CustomEvent<boolean>).detail);
    setCookieBannerVisible(readCookieChoice() === null && location.pathname !== "/free-lesson");
    window.addEventListener("qastart:cookie-banner-visibility", syncBannerVisibility);
    return () =>
      window.removeEventListener("qastart:cookie-banner-visibility", syncBannerVisibility);
  }, [location.pathname]);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("qastart:mentor-chat-visibility", { detail: panelOpen }));
  }, [panelOpen]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("chat") === "open") setPanelOpen(true);
  }, [location.pathname]);

  const refresh = useCallback(
    async (quiet = false) => {
      if (
        !guestToken ||
        loading ||
        isAdmin ||
        (embedded ? !user : Boolean(user)) ||
        requestInFlight.current
      )
        return;
      requestInFlight.current = true;
      if (!quiet) setLoadingMessages(true);
      try {
        const result = await loadMentorConversation({
          data: {
            accessToken: session?.access_token,
            guestToken,
            name: guestName || undefined,
            email: guestEmail || undefined,
          },
        });
        setConversationId(result.conversationId);
        setMessages(result.messages as Message[]);
        setHasSentFirstMessage(
          (current) =>
            current || result.messages.some((message) => message.sender_role !== "mentor"),
        );
        setConnectionLost(false);
        setErrorText("");
        if (panelOpen && result.conversationId) {
          await markMentorConversationRead({
            data: {
              accessToken: session?.access_token,
              guestToken,
              conversationId: result.conversationId,
            },
          });
          setMessages((current) =>
            current.map((message) =>
              message.sender_role === "mentor"
                ? { ...message, read_at: message.read_at ?? new Date().toISOString() }
                : message,
            ),
          );
        }
      } catch (error) {
        setConnectionLost(true);
        if (!quiet)
          setErrorText(error instanceof Error ? error.message : "Не удалось загрузить переписку.");
      } finally {
        requestInFlight.current = false;
        setLoadingMessages(false);
      }
    },
    [
      guestToken,
      guestName,
      guestEmail,
      loading,
      isAdmin,
      embedded,
      user,
      session?.access_token,
      panelOpen,
    ],
  );

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 6000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!conversationId || isAdmin || !user) return;
    const channel = supabase
      .channel(`mentor-chat:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "mentor_messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => void refresh(true),
      )
      .subscribe((status) =>
        setConnectionLost(status === "CHANNEL_ERROR" || status === "TIMED_OUT"),
      );
    return () => void supabase.removeChannel(channel);
  }, [conversationId, isAdmin, user, refresh]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, panelOpen]);

  useEffect(() => {
    if (guestName) window.localStorage.setItem(GUEST_NAME_KEY, guestName.slice(0, 100));
    else window.localStorage.removeItem(GUEST_NAME_KEY);
  }, [guestName]);
  useEffect(() => {
    if (guestEmail) window.localStorage.setItem(GUEST_EMAIL_KEY, guestEmail.slice(0, 254));
    else window.localStorage.removeItem(GUEST_EMAIL_KEY);
  }, [guestEmail]);

  if (isAdmin || location.pathname.startsWith("/admin") || (embedded ? !user : Boolean(user)))
    return null;

  const unreadCount = panelOpen
    ? 0
    : messages.filter((message) => message.sender_role === "mentor" && !message.read_at).length;

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if ((!body && !pendingFiles.length) || busy) return;
    if (!user && !guestName.trim()) {
      setErrorText("Укажи имя, чтобы отправить сообщение.");
      return;
    }
    setBusy(true);
    setErrorText("");
    const requestId = crypto.randomUUID();
    const optimistic: Message = {
      id: requestId,
      conversation_id: conversationId ?? "",
      sender_id: user?.id ?? null,
      sender_role: user ? "student" : "guest",
      sender_name: user?.user_metadata?.full_name ?? guestName ?? "Гость",
      body,
      attachments: [],
      created_at: new Date().toISOString(),
      read_at: null,
      client_request_id: requestId,
    };
    setMessages((current) => [...current, optimistic]);
    setDraft("");
    try {
      let attachments: { path: string; name: string; type: string; size: number }[] = [];
      if (pendingFiles.length) {
        const uploaded = await uploadMentorChatFiles(pendingFiles, {
          accessToken: session?.access_token,
          guestToken,
          name: guestName || undefined,
          email: guestEmail || undefined,
        });
        setConversationId(uploaded.conversationId);
        attachments = uploaded.attachments;
      }
      await sendMentorChatMessage({
        data: {
          accessToken: session?.access_token,
          guestToken,
          body,
          requestId,
          name: guestName || undefined,
          email: guestEmail || undefined,
          attachments,
        },
      });
      setHasSentFirstMessage(true);
      setPendingFiles([]);
      await refresh(true);
    } catch (error) {
      setDraft(body);
      setMessages((current) => current.filter((message) => message.id !== requestId));
      setErrorText(
        error instanceof Error
          ? error.message
          : "Не удалось отправить сообщение. Попробуй ещё раз.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={
        embedded
          ? "mt-4 flex w-full flex-col gap-3"
          : `fixed ${cookieBannerVisible ? "bottom-52 sm:bottom-6" : "bottom-4 sm:bottom-6"} right-4 z-[70] flex flex-col items-end gap-3 sm:right-6`
      }
    >
      {panelOpen && (
        <section
          aria-label="Чат с наставником"
          className={`flex ${embedded ? "h-[min(28rem,60vh)] w-full" : "h-[min(34rem,calc(100dvh-6rem))] w-[min(23rem,calc(100vw-2rem))]"} flex-col overflow-hidden rounded-2xl border border-primary/15 bg-card shadow-[0_24px_70px_-22px_hsl(var(--foreground)/0.32)]`}
        >
          <header className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-full bg-white/15">
                <MessageSquare className="size-5" />
              </span>
              <div>
                <h2 className="text-sm font-bold">Наставник QA Start</h2>
                <p className="text-xs text-primary-foreground/80">Поддержка и вопросы о курсе</p>
              </div>
            </div>
            <button
              type="button"
              className="rounded-md p-1.5 hover:bg-white/15"
              aria-label="Закрыть чат"
              onClick={() => setPanelOpen(false)}
            >
              <X className="size-4" />
            </button>
          </header>

          {!user && !hasSentFirstMessage && (
            <div className="grid grid-cols-2 gap-2 border-b border-border bg-background p-3">
              <input
                aria-label="Имя для чата"
                autoComplete="name"
                form="mentor-chat-message-form"
                required
                aria-required="true"
                maxLength={100}
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                placeholder="Имя *"
                className="min-w-0 rounded-lg border border-border bg-card px-2.5 py-2 text-xs outline-none focus:border-primary"
              />
              <input
                aria-label="Email для уведомлений"
                autoComplete="email"
                type="email"
                maxLength={254}
                value={guestEmail}
                onChange={(event) => setGuestEmail(event.target.value)}
                placeholder="Email для ответа"
                className="min-w-0 rounded-lg border border-border bg-card px-2.5 py-2 text-xs outline-none focus:border-primary"
              />
            </div>
          )}

          <div className="flex-1 space-y-3 overflow-y-auto bg-background/70 p-4" aria-live="polite">
            <p className="text-center text-xs text-muted-foreground">Сегодня</p>
            {loadingMessages && !messages.length && (
              <div className="flex justify-center py-8">
                <LoaderCircle className="size-5 animate-spin text-primary" />
              </div>
            )}
            {!loadingMessages && !messages.length && (
              <div className="rounded-2xl rounded-tl-md bg-primary-soft px-3 py-3 text-sm leading-6 text-foreground">
                Привет! 👋
                <br />
                Если у тебя есть вопросы о курсе или обучении, напиши мне. Буду рад помочь!
              </div>
            )}
            {messages.map((message) => (
              <div
                key={message.id}
                className={`max-w-[90%] ${message.sender_role === "mentor" ? "mr-auto" : "ml-auto"}`}
              >
                <div
                  className={`rounded-2xl px-3 py-2.5 text-sm leading-6 ${message.sender_role === "mentor" ? "rounded-tl-md bg-primary-soft text-foreground" : "rounded-tr-md bg-primary text-primary-foreground"}`}
                >
                  {message.body}
                  <MentorChatAttachmentList attachments={message.attachments ?? []} compact />
                </div>
                <div
                  className={`mt-1 text-[11px] text-muted-foreground ${message.sender_role === "mentor" ? "text-left" : "text-right"}`}
                >
                  {formatTime(message.created_at)}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
            {connectionLost && (
              <p className="text-center text-xs text-muted-foreground">
                Соединение прервалось. Переподключаемся…
              </p>
            )}
            {errorText && (
              <p
                role="alert"
                className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {errorText}
              </p>
            )}
          </div>

          {!user && !guestEmail && (
            <p className="border-t border-border px-3 py-2 text-center text-xs text-muted-foreground">
              Ответ появится здесь. Укажи email, чтобы получить уведомление.
            </p>
          )}
          {pendingFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-border bg-card px-3 py-2">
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
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <form
            id="mentor-chat-message-form"
            onSubmit={(event) => void sendMessage(event)}
            className="flex items-center gap-2 border-t border-border bg-card p-3"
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
            <button
              type="button"
              aria-label="Добавить вложения"
              title="Добавить изображения или файлы"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-50"
            >
              <Paperclip className="size-4" />
            </button>
            <input
              aria-label="Сообщение наставнику"
              value={draft}
              maxLength={4000}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Напиши сообщение…"
              className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={busy || (!draft.trim() && !pendingFiles.length)}
              aria-label="Отправить сообщение"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </button>
          </form>
        </section>
      )}
      {!panelOpen && (
        <div className={embedded ? "flex w-full" : "flex items-center gap-2"}>
          {!embedded && (
            <button
              type="button"
              aria-label="Есть вопрос? Напишите"
              onClick={() => {
                setPanelOpen(true);
                void refresh(true);
              }}
              className="rounded-2xl border border-primary/10 bg-white px-3 py-2.5 text-xs font-medium text-foreground shadow-[0_8px_24px_-12px_hsl(var(--foreground)/0.28)] transition hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:text-sm"
            >
              Есть вопрос? Напишите
            </button>
          )}
          <button
            type="button"
            aria-label={`${embedded ? "Написать наставнику" : "Открыть чат с наставником"}${unreadCount ? `, непрочитанных сообщений: ${unreadCount}` : ""}`}
            onClick={() => {
              setPanelOpen(true);
              void refresh(true);
            }}
            className={`relative flex ${embedded ? "h-11 w-full gap-2 rounded-xl" : "size-14 rounded-full"} items-center justify-center bg-primary text-primary-foreground shadow-[0_14px_40px_-12px_hsl(var(--primary)/0.7)] transition hover:scale-105 hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2`}
          >
            <MessageCircle className="size-6" />
            {embedded && <span>Написать наставнику</span>}
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-destructive px-1 text-[10px] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
