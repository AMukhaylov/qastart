import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpenCheck, CheckCircle2, Sparkles } from "lucide-react";
import { InteractiveLesson } from "@/components/interactive-lesson";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { publicSeo } from "@/lib/seo";
import type { LessonBlock } from "@/lib/interactive-lesson";
import { getActivityVisitorId } from "@/lib/site-activity";
import { COOKIE_CONSENT_CHANGE_EVENT, hasOptionalTrackingConsent } from "@/lib/cookie-consent";
import { getPublicFreeLesson, recordFreeLessonEvent } from "@/server/free-lesson.functions";

export const Route = createFileRoute("/free-lesson")({
  head: () =>
    publicSeo({
      title: "Бесплатный урок по тестированию ПО для начинающих | QA Start",
      description:
        "Пройди целиком первый урок QA Start бесплатно: узнай, что такое тестирование, и попробуй интерактивные задания.",
      path: "/free-lesson",
    }),
  loader: () => getPublicFreeLesson(),
  component: FreeLessonPage,
});

function FreeLessonPage() {
  const { lesson, blocks } = Route.useLoaderData();
  const [started, setStarted] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [visitorId, setVisitorId] = useState<string | null>(null);
  const pageViewSent = useRef(false);

  useEffect(() => {
    const reportVisit = () => {
      if (!hasOptionalTrackingConsent() || pageViewSent.current) return;
      try {
        const id = getActivityVisitorId(window.sessionStorage);
        pageViewSent.current = true;
        setVisitorId(id);
        const params = new URLSearchParams(window.location.search);
        void recordFreeLessonEvent({
          data: {
            visitorId: id,
            eventType: "page_view",
            utmSource: params.get("utm_source")?.slice(0, 100) ?? undefined,
            utmMedium: params.get("utm_medium")?.slice(0, 100) ?? undefined,
            utmCampaign: params.get("utm_campaign")?.slice(0, 150) ?? undefined,
          },
        }).catch(() => {});
      } catch {
        // Tracking is optional; the lesson remains available if storage is disabled.
      }
    };
    reportVisit();
    window.addEventListener(COOKIE_CONSENT_CHANGE_EVENT, reportVisit);
    return () => window.removeEventListener(COOKIE_CONSENT_CHANGE_EVENT, reportVisit);
  }, []);

  async function track(
    eventType: "lesson_started" | "answer" | "lesson_completed" | "registration_click",
    eventKey?: string,
    detail?: string,
  ) {
    if (!hasOptionalTrackingConsent()) return;
    try {
      const id = visitorId ?? getActivityVisitorId(window.sessionStorage);
      if (!visitorId) setVisitorId(id);
      await recordFreeLessonEvent({ data: { visitorId: id, eventType, eventKey, detail } });
    } catch {
      // Analytics is best-effort and must not interrupt the lesson.
    }
  }

  const finishLesson = async () => {
    await track("lesson_completed");
    setCompleted(true);
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader showLoginButton />
      <main className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6 lg:pt-14">
        <div className="mx-auto max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/10 bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary">
            <Sparkles className="h-4 w-4" /> Бесплатный открытый урок
          </div>
          <p className="text-sm font-bold uppercase tracking-[0.14em] text-primary">
            День 1 · QA Start
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {lesson.title}
          </h1>
          <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
            {lesson.description || "Знакомство с профессией QA и базовыми понятиями."}
          </p>

          {!started ? (
            <section className="mt-8 rounded-3xl border border-primary/15 bg-card p-6 shadow-[var(--shadow-soft)] sm:p-8">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <BookOpenCheck className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold">Весь первый урок — открыт</h2>
                  <p className="mt-2 leading-relaxed text-muted-foreground">
                    Проходи объяснения и интерактивные вопросы в удобном темпе. Регистрация для
                    этого урока не нужна.
                  </p>
                  <Button
                    className="mt-5"
                    variant="hero"
                    size="lg"
                    onClick={() => {
                      setStarted(true);
                      void track("lesson_started");
                    }}
                  >
                    <BookOpenCheck className="h-4 w-4" />
                    Начать бесплатный урок
                  </Button>
                </div>
              </div>
            </section>
          ) : (
            <>
              <div className="mt-8 rounded-2xl border border-primary/15 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-7">
                <InteractiveLesson
                  blocks={blocks as LessonBlock[]}
                  completedBlockIds={new Set()}
                  onBlocksCompleted={() => Promise.resolve(true)}
                  onQuestionAnswered={async (blockId, selectedIndexes) => {
                    await track("answer", blockId, selectedIndexes.join(","));
                    return true;
                  }}
                  onVisualChoiceSelected={(blockId, selectedIndexes) => {
                    void track("answer", blockId, selectedIndexes.join(","));
                  }}
                  lessonDay={1}
                  lessonTitle={lesson.title}
                  legacyContent={lesson.content ?? undefined}
                  previewMode
                />
              </div>

              {!completed ? (
                <div className="mt-8 rounded-2xl border border-primary/15 bg-primary-soft/50 p-6 text-center sm:p-8">
                  <h2 className="text-xl font-extrabold">Дошёл до конца первого урока?</h2>
                  <p className="mt-2 text-muted-foreground">
                    Заверши бесплатный урок, чтобы увидеть, как продолжить обучение.
                  </p>
                  <Button
                    className="mt-5"
                    variant="hero"
                    size="lg"
                    onClick={() => void finishLesson()}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Завершить бесплатный урок
                  </Button>
                </div>
              ) : (
                <section className="mt-8 rounded-3xl bg-gradient-to-br from-primary to-indigo-700 p-6 text-center text-primary-foreground shadow-[var(--shadow-soft)] sm:p-9">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/15">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 text-2xl font-extrabold">Отличное начало!</h2>
                  <p className="mx-auto mt-2 max-w-xl text-primary-foreground/85">
                    Первый урок пройден. Создай аккаунт, чтобы открыть личный кабинет и продолжить
                    курс QA Start.
                  </p>
                  <Button
                    asChild
                    variant="secondary"
                    size="lg"
                    className="mt-6 bg-white text-primary hover:bg-white/90"
                  >
                    <a
                      href="/#registration-form"
                      onClick={async (event) => {
                        event.preventDefault();
                        await track("registration_click");
                        window.location.href = "/#registration-form";
                      }}
                    >
                      Зарегистрироваться и продолжить <ArrowRight className="h-4 w-4" />
                    </a>
                  </Button>
                  <p className="mt-3 text-sm text-primary-foreground/75">
                    Первый урок бесплатный · полный индивидуальный курс — 5 000 ₽
                  </p>
                </section>
              )}
            </>
          )}
          <div className="mt-8 text-center text-sm text-muted-foreground">
            <Link to="/" className="font-semibold text-primary hover:underline">
              На главную QA Start
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
