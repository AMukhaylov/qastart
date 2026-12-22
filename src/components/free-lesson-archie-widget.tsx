import { useState } from "react";
import { Bot, LoaderCircle, MessageCircle, Send, X } from "lucide-react";
import archieIdle from "@/assets/archie-idle-256.png";
import { getActivityVisitorId } from "@/lib/site-activity";
import { askFreeLessonArchie } from "@/server/free-lesson.functions";

type Message = { role: "user" | "assistant"; content: string };

export function FreeLessonArchieWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Привет! Я Арчи. Спрашивай про первый урок — помогу разобраться.",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || loading) return;

    const history = messages.slice(-8);
    setMessages((current) => [...current, { role: "user", content: message }]);
    setDraft("");
    setError("");
    setLoading(true);
    try {
      const visitorId = getActivityVisitorId(window.sessionStorage);
      const result = await askFreeLessonArchie({
        data: { visitorId, message, history },
      });
      setMessages((current) => [...current, { role: "assistant", content: result.answer }]);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Арчи сейчас не смог ответить. Попробуй ещё раз.",
      );
      setDraft(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open && (
        <section
          role="dialog"
          aria-label="Чат с Арчи"
          className="flex h-[min(34rem,calc(100dvh-6rem))] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-primary/15 bg-card shadow-[0_24px_70px_-22px_hsl(var(--foreground)/0.32)]"
        >
          <header className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-3">
              <img src={archieIdle} alt="" className="size-9 rounded-full bg-white/15 p-1" />
              <div>
                <h2 className="text-sm font-bold">Арчи</h2>
                <p className="text-xs text-primary-foreground/80">ИИ-помощник по уроку</p>
              </div>
            </div>
            <button
              type="button"
              className="rounded-md p-1.5 hover:bg-white/15"
              aria-label="Закрыть чат"
              onClick={() => setOpen(false)}
            >
              <X className="size-4" />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-background/70 p-4" aria-live="polite">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-3 py-2.5 text-sm leading-relaxed ${
                  message.role === "user"
                    ? "ml-auto bg-primary text-primary-foreground"
                    : "bg-primary-soft text-foreground"
                }`}
              >
                {message.content}
              </div>
            ))}
            {loading && (
              <div className="flex w-fit items-center gap-2 rounded-2xl bg-primary-soft px-3 py-2 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" /> Арчи думает…
              </div>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>

          <form
            onSubmit={sendMessage}
            className="flex items-end gap-2 border-t border-border bg-card p-3"
          >
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="Напиши вопрос Арчи…"
              aria-label="Вопрос Арчи"
              maxLength={1200}
              rows={2}
              className="max-h-28 min-h-11 flex-1 resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              aria-label="Отправить вопрос"
              disabled={!draft.trim() || loading}
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="size-4" />
            </button>
          </form>
        </section>
      )}

      <div className="flex items-center gap-2">
        <span className="rounded-full border border-primary/15 bg-card px-3 py-2 text-sm font-medium shadow-sm">
          Спроси Арчи
        </span>
        <button
          type="button"
          aria-label={open ? "Закрыть чат с Арчи" : "Открыть чат с Арчи"}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:scale-105"
        >
          {open ? <X className="size-6" /> : <MessageCircle className="size-6" />}
          <Bot className="sr-only" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
