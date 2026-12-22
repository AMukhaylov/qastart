import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Bot, LoaderCircle, Send, X } from "lucide-react";
import archieIdle from "@/assets/archie-idle-256.png";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_ARCHIE_MOTIVATION_MESSAGES,
  pickArchieGreetingMessage,
  pickArchieMotivationMessage,
  type ArchieMotivationMessages,
} from "@/lib/archie";
import { getActivityVisitorId } from "@/lib/site-activity";
import {
  askFreeLessonArchie,
  getPublicFreeLessonArchieSettings,
} from "@/server/free-lesson.functions";

type Message = { role: "user" | "assistant"; content: string };
type LessonProgress = { activeStep: number; totalSteps: number };

const QUICK_ACTIONS = [
  { label: "Объясни проще", prompt: "Объясни проще, коротко и понятным языком." },
  { label: "Приведи пример", prompt: "Приведи небольшой пример по теме первого урока." },
  { label: "Дай подсказку", prompt: "Дай мне подсказку, но не раскрывай готовый ответ." },
  {
    label: "Проверь моё понимание",
    prompt: "Задай один короткий вопрос, чтобы проверить моё понимание.",
  },
];

const FALLBACK_GREETING = "Привет! 👋 Я Арчи, твой ИИ-помощник. У тебя всё получится, а я помогу!";
const IDLE_REMINDER_MS = 90_000;
const IDLE_CHECK_MS = 15_000;

export function FreeLessonArchieWidget({ progress }: { progress: LessonProgress }) {
  const [open, setOpen] = useState(false);
  const [greetingVisible, setGreetingVisible] = useState(false);
  const [greeting, setGreeting] = useState(FALLBACK_GREETING);
  const [name, setName] = useState("Арчи");
  const [subtitle, setSubtitle] = useState("ИИ-помощник по уроку");
  const [maxLength, setMaxLength] = useState(1200);
  const [quickActionsEnabled, setQuickActionsEnabled] = useState(true);
  const [motivationMessages, setMotivationMessages] = useState<ArchieMotivationMessages>(
    DEFAULT_ARCHIE_MOTIVATION_MESSAGES,
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const lastActivityAt = useRef(Date.now());
  const previousProgress = useRef(progress);
  const midpointMessageShown = useRef(false);
  const greetingTimeout = useRef<number | null>(null);

  const showGreeting = useCallback((message: string, duration = 9000) => {
    if (!message.trim()) return;
    setGreeting(message);
    setGreetingVisible(true);
    if (greetingTimeout.current !== null) window.clearTimeout(greetingTimeout.current);
    greetingTimeout.current = window.setTimeout(() => setGreetingVisible(false), duration);
  }, []);

  useEffect(() => {
    let active = true;
    void getPublicFreeLessonArchieSettings()
      .then((settings) => {
        if (!active) return;
        setName(settings.name || "Арчи");
        setSubtitle(settings.subtitle || "ИИ-помощник по уроку");
        setQuickActionsEnabled(settings.quickActionsEnabled);
        setMaxLength(settings.maxMessageLength);
        setMotivationMessages(settings.motivationMessages as ArchieMotivationMessages);
        const message = pickArchieGreetingMessage(
          (settings.firstLessonGreetings ?? []).map((text) => ({ text, enabled: true })),
          null,
        );
        showGreeting(message || FALLBACK_GREETING);
        lastActivityAt.current = Date.now();
      })
      .catch(() => {
        if (active) showGreeting(FALLBACK_GREETING);
      });
    return () => {
      active = false;
      if (greetingTimeout.current !== null) window.clearTimeout(greetingTimeout.current);
    };
  }, [showGreeting]);

  useEffect(() => {
    const previous = previousProgress.current;
    previousProgress.current = progress;
    if (open || previous.totalSteps === 0 || progress.totalSteps === 0) return;
    if (previous.activeStep >= 0 && progress.activeStep === -1) {
      const visitorId = getActivityVisitorId(window.sessionStorage);
      showGreeting(pickArchieMotivationMessage(motivationMessages, "lessonComplete", visitorId));
      lastActivityAt.current = Date.now();
      return;
    }
    if (progress.activeStep === previous.activeStep || progress.activeStep < 0) return;
    const completedRatio = (previous.activeStep + 1) / progress.totalSteps;
    const category =
      completedRatio >= 0.5 && !midpointMessageShown.current ? "midLesson" : "encouragement";
    if (category === "midLesson") midpointMessageShown.current = true;
    showGreeting(
      pickArchieMotivationMessage(
        motivationMessages,
        category,
        `free-lesson-${category}:${progress.activeStep}:${progress.totalSteps}`,
      ),
    );
    lastActivityAt.current = Date.now();
  }, [motivationMessages, open, progress, showGreeting]);

  useEffect(() => {
    const markActivity = () => {
      lastActivityAt.current = Date.now();
    };
    window.addEventListener("pointerdown", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity);
    window.addEventListener("scroll", markActivity, { passive: true });
    const timer = window.setInterval(() => {
      if (open || document.visibilityState !== "visible") return;
      if (Date.now() - lastActivityAt.current < IDLE_REMINDER_MS) return;
      lastActivityAt.current = Date.now();
      const visitorId = getActivityVisitorId(window.sessionStorage);
      showGreeting(
        pickArchieMotivationMessage(
          motivationMessages,
          "encouragement",
          `free-lesson-reminder:${visitorId}:${Math.floor(Date.now() / IDLE_REMINDER_MS)}`,
        ),
      );
    }, IDLE_CHECK_MS);
    return () => {
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
      window.removeEventListener("scroll", markActivity);
      window.clearInterval(timer);
    };
  }, [motivationMessages, open, showGreeting]);

  useEffect(
    () => () => {
      if (greetingTimeout.current !== null) window.clearTimeout(greetingTimeout.current);
    },
    [],
  );

  async function sendMessage(text = draft) {
    const message = text.trim();
    if (!message || loading) return;

    const history = messages.slice(-8);
    setMessages((current) => [...current, { role: "user", content: message }]);
    setDraft("");
    setError("");
    setGreetingVisible(false);
    lastActivityAt.current = Date.now();
    setLoading(true);
    try {
      const visitorId = getActivityVisitorId(window.sessionStorage);
      const result = await askFreeLessonArchie({ data: { visitorId, message, history } });
      setMessages((current) => [...current, { role: "assistant", content: result.answer }]);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Арчи сейчас не смог ответить. Попробуй ещё раз чуть позже.",
      );
      setDraft(message);
    } finally {
      setLoading(false);
    }
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  return (
    <>
      {!open && greetingVisible && (
        <div
          data-testid="free-lesson-archie-greeting"
          className="fixed bottom-20 right-20 z-[70] flex max-w-[min(13.5rem,calc(100vw-6rem))] items-start gap-2 rounded-2xl border border-primary/15 bg-card px-3.5 py-2.5 text-sm leading-snug text-foreground shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-300 sm:bottom-[5.75rem] sm:right-[6.25rem]"
        >
          <span>{greeting}</span>
          <button
            type="button"
            className="-mr-1 -mt-1 shrink-0 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => setGreetingVisible(false)}
            aria-label="Скрыть приветствие Арчи"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {open && (
        <section
          id="free-lesson-archie-panel"
          role="dialog"
          aria-label="Чат с Арчи"
          className={`fixed bottom-[5.25rem] right-3 z-[70] flex w-[calc(100vw-1.5rem)] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-primary/15 bg-card text-foreground shadow-[0_24px_70px_-22px_hsl(var(--foreground)/0.32)] sm:bottom-24 sm:right-6 ${messages.length || loading ? "h-[min(500px,calc(100dvh-7rem))]" : "h-[min(350px,calc(100dvh-7rem))]"}`}
        >
          <header className="flex shrink-0 items-center gap-3 border-b border-border bg-primary-soft/35 px-3.5 py-3 sm:px-4">
            <img
              src={archieIdle}
              alt=""
              className="h-10 w-10 shrink-0 rounded-full shadow-sm ring-2 ring-background"
            />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold leading-tight">{name}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Свернуть чат Арчи"
              onClick={() => {
                setOpen(false);
                lastActivityAt.current = Date.now();
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          </header>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 sm:p-4" aria-live="polite">
            <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-primary-soft/70 px-3.5 py-2.5 text-sm leading-relaxed">
              {greeting}
            </div>
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[92%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    message.role === "user"
                      ? "rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-tl-sm bg-muted"
                  }`}
                >
                  {message.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="h-4 w-4 animate-spin" /> Арчи думает…
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-border bg-background p-3">
            {quickActionsEnabled && (
              <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
                {QUICK_ACTIONS.map((action) => (
                  <Button
                    key={action.label}
                    type="button"
                    variant="soft"
                    size="sm"
                    className="shrink-0 text-xs"
                    disabled={loading}
                    onClick={() => void sendMessage(action.prompt)}
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <Textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder="Напиши вопрос…"
                maxLength={maxLength}
                rows={2}
                className="max-h-32 min-h-12 resize-y"
                aria-label="Сообщение Арчи"
              />
              <Button
                type="button"
                size="icon"
                className="h-12 w-12 shrink-0"
                aria-label="Отправить сообщение"
                disabled={!draft.trim() || loading}
                onClick={() => void sendMessage()}
              >
                {loading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
            {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
            <p className="mt-2 text-right text-xs text-muted-foreground">
              {draft.length}/{maxLength} · Enter — отправить, Shift+Enter — новая строка
            </p>
          </div>
        </section>
      )}

      <button
        type="button"
        data-testid="free-lesson-archie-button"
        className="fixed bottom-4 right-4 z-[70] flex h-14 w-14 items-center justify-center rounded-full border-2 border-background bg-primary shadow-[0_8px_28px_-8px_hsl(var(--primary)/0.75)] transition duration-200 hover:scale-105 hover:shadow-[0_12px_34px_-8px_hsl(var(--primary)/0.8)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 active:scale-95 sm:bottom-5 sm:right-6 sm:h-16 sm:w-16"
        onClick={() => {
          setOpen((value) => !value);
          setGreetingVisible(false);
          lastActivityAt.current = Date.now();
        }}
        aria-label={open ? "Закрыть чат с Арчи" : "Спросить Арчи"}
        aria-expanded={open}
        aria-controls="free-lesson-archie-panel"
      >
        <img
          src={archieIdle}
          alt=""
          className="absolute inset-1 h-[calc(100%-0.5rem)] w-[calc(100%-0.5rem)] rounded-full object-cover ring-2 ring-white/90"
        />
        <span className="absolute bottom-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground sm:bottom-1 sm:right-1">
          {open ? <X className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
        </span>
        <span className="sr-only">{name}, помощник бесплатного урока</span>
      </button>
    </>
  );
}
