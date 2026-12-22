import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { InteractiveLesson } from "@/components/interactive-lesson";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { publicSeo } from "@/lib/seo";
import type { LessonBlock } from "@/lib/interactive-lesson";
import { getActivityVisitorId } from "@/lib/site-activity";
import { getPublicCourseOffer } from "@/server/commerce.functions";
import { getPublicFreeLesson, recordFreeLessonEvent } from "@/server/free-lesson.functions";
import {
  NewYearPromotionDialog,
  type PromoBannerData,
} from "@/components/new-year-promotion-dialog";

const FREE_LESSON_PENDING_PROMO_KEY = "qastart:free-lesson-pending-promo";

export const Route = createFileRoute("/free-lesson")({
  head: () =>
    publicSeo({
      title: "Бесплатный урок по тестированию ПО для начинающих | QA Start",
      description:
        "Пройди целиком первый урок QA Start бесплатно: узнай, что такое тестирование, и попробуй интерактивные задания.",
      path: "/free-lesson",
    }),
  loader: async () => {
    const [lessonData, offer] = await Promise.all([
      getPublicFreeLesson(),
      getPublicCourseOffer().catch(() => null),
    ]);
    return { ...lessonData, promotion: offer?.promotion ?? null };
  },
  component: FreeLessonPage,
});

function FreeLessonPage() {
  const { lesson, blocks, promotion } = Route.useLoaderData();
  const [completed, setCompleted] = useState(false);
  const [completedBlockIds, setCompletedBlockIds] = useState<Set<string>>(() => new Set());
  const [promoDialogOpen, setPromoDialogOpen] = useState(false);
  const [visitorId, setVisitorId] = useState<string | null>(null);
  const pageViewSent = useRef(false);
  const promoTriggered = useRef(false);

  const handleStepChange = useCallback(
    (activeStep: number, totalSteps: number) => {
      if (promoTriggered.current || !promotion || totalSteps < 2) return;
      if (activeStep < Math.floor(totalSteps * 0.75)) return;
      promoTriggered.current = true;
      try {
        const snoozeUntil = Number(
          window.localStorage.getItem("qastart:newyear-promo-snooze") || 0,
        );
        if (snoozeUntil > Date.now()) return;
      } catch {
        // Show the promotion even when browser storage is unavailable.
      }
      setPromoDialogOpen(true);
    },
    [promotion],
  );

  useEffect(() => {
    if (pageViewSent.current) return;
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
      void recordFreeLessonEvent({
        data: { visitorId: id, eventType: "lesson_started" },
      }).catch(() => {});
    } catch {
      // Analytics is best-effort and must not interrupt the lesson.
    }
  }, []);

  async function track(
    eventType: "answer" | "lesson_completed" | "registration_click",
    eventKey?: string,
    detail?: string,
  ) {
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

  function claimPromotion() {
    if (!promotion) return;
    try {
      window.localStorage.setItem(
        "qastart:newyear-promo-snooze",
        String(Date.now() + 24 * 60 * 60 * 1000),
      );
      window.sessionStorage.setItem(FREE_LESSON_PENDING_PROMO_KEY, promotion.code);
    } catch {
      // The public promotion remains available on the landing page if storage is blocked.
    }
    window.location.href = "/#registration-form";
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader showPublicNavigation={false} showLoginButton showHomeButton />
      <NewYearPromotionDialog
        open={promoDialogOpen}
        promotion={promotion as PromoBannerData | null}
        onOpenChange={(open) => {
          setPromoDialogOpen(open);
          if (!open) {
            try {
              window.localStorage.setItem(
                "qastart:newyear-promo-snooze",
                String(Date.now() + 24 * 60 * 60 * 1000),
              );
            } catch {
              // The dialog stays dismissed for the current page visit.
            }
          }
        }}
        onClaim={claimPromotion}
        onCopy={() => {}}
        onShown={() => {}}
      />
      <section
        className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 lg:pt-6"
        aria-label="Первый урок QA Start"
      >
        <div className="relative aspect-[1672/859] overflow-hidden rounded-3xl bg-primary-soft shadow-[var(--shadow-soft)]">
          <img
            src="/images/free-lesson-hero-v2.png"
            alt="День 1 QA Start — Что такое тестирование?"
            className="absolute left-0 top-[-9.5%] h-auto w-full max-w-none"
            fetchPriority="high"
          />
        </div>
      </section>
      <main className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6 lg:pt-14">
        <div className="mx-auto max-w-3xl">
          <p className="text-sm font-bold uppercase tracking-[0.14em] text-primary">
            День 1 · QA Start
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {lesson.title}
          </h1>
          <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
            {lesson.description || "Знакомство с профессией QA и базовыми понятиями."}
          </p>

          <div className="mt-8 rounded-2xl border border-primary/15 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-7">
            <InteractiveLesson
              blocks={blocks as LessonBlock[]}
              completedBlockIds={completedBlockIds}
              onBlocksCompleted={async (blockIds) => {
                setCompletedBlockIds((current) => new Set([...current, ...blockIds]));
                return true;
              }}
              onQuestionAnswered={async (blockId, selectedIndexes) => {
                await track("answer", blockId, selectedIndexes.join(","));
                return true;
              }}
              onVisualChoiceSelected={(blockId, selectedIndexes) => {
                void track("answer", blockId, selectedIndexes.join(","));
              }}
              lessonDay={1}
              lessonTitle={lesson.title}
              onStepChange={handleStepChange}
              legacyContent={lesson.content ?? undefined}
              previewMode
              stepThroughPreview
            />
          </div>

          {!completed ? (
            <div className="mt-8 rounded-2xl border border-primary/15 bg-primary-soft/50 p-6 text-center sm:p-8">
              <h2 className="text-xl font-extrabold">Дошёл до конца первого урока?</h2>
              <p className="mt-2 text-muted-foreground">
                Заверши бесплатный урок, чтобы увидеть, как продолжить обучение.
              </p>
              <Button className="mt-5" variant="hero" size="lg" onClick={() => void finishLesson()}>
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
                Первый урок пройден. Создай аккаунт, чтобы открыть личный кабинет и продолжить курс
                QA Start.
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
