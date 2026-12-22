import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { InteractiveLesson } from "@/components/interactive-lesson";
import { FreeLessonRegistrationDialog } from "@/components/free-lesson-registration-dialog";
import { FreeLessonArchieWidget } from "@/components/free-lesson-archie-widget";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { publicSeo } from "@/lib/seo";
import type { LessonBlock } from "@/lib/interactive-lesson";
import { getActivityVisitorId } from "@/lib/site-activity";
import { formatRuble } from "@/lib/currency";
import { getPublicCourseOffer } from "@/server/commerce.functions";
import { getPublicFreeLesson, recordFreeLessonEvent } from "@/server/free-lesson.functions";
import { CompletionConfetti } from "@/components/completion-confetti";
import { trackVkGoalOnce } from "@/lib/vk-pixel";
import {
  NewYearPromotionDialog,
  type PromoBannerData,
} from "@/components/new-year-promotion-dialog";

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
  const [registrationDialogOpen, setRegistrationDialogOpen] = useState(false);
  const [lessonProgress, setLessonProgress] = useState({ activeStep: 0, totalSteps: 0 });
  const [appliedPromotion, setAppliedPromotion] = useState<PromoBannerData | null>(null);
  const [visitorId, setVisitorId] = useState<string | null>(null);
  const pageViewSent = useRef(false);
  const promoTriggered = useRef(false);
  const completionRecorded = useRef(false);
  const completionEventPromise = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!promotion) return;
    try {
      const claimedCode = window.sessionStorage.getItem("qastart:free-lesson-applied-promo");
      if (claimedCode === promotion.code) setAppliedPromotion(promotion as PromoBannerData);
    } catch {
      // The applied promotion remains available for the current page visit.
    }
  }, [promotion]);

  const handleStepChange = useCallback(
    (activeStep: number, totalSteps: number) => {
      setLessonProgress((current) =>
        current.activeStep === activeStep && current.totalSteps === totalSteps
          ? current
          : { activeStep, totalSteps },
      );
      if (totalSteps > 0 && activeStep === -1) {
        if (completionRecorded.current) return;
        completionRecorded.current = true;
        setCompleted(true);
        try {
          trackVkGoalOnce("free_lesson_completed", getActivityVisitorId(window.sessionStorage));
        } catch {
          // A conversion pixel must never prevent lesson completion.
        }
        if (promotion && !promoTriggered.current) {
          promoTriggered.current = true;
          setPromoDialogOpen(true);
        }
        try {
          const id = getActivityVisitorId(window.sessionStorage);
          setVisitorId(id);
          completionEventPromise.current = recordFreeLessonEvent({
            data: { visitorId: id, eventType: "lesson_completed" },
          })
            .then(() => undefined)
            .catch(() => undefined);
        } catch {
          // Lesson completion should still be shown if browser storage is unavailable.
        }
        return;
      }
      if (promoTriggered.current || !promotion || totalSteps < 2) return;
      if (activeStep < Math.floor(totalSteps * 0.75)) return;
      promoTriggered.current = true;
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
      trackVkGoalOnce("free_lesson_started", id);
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
    eventType:
      | "answer"
      | "lesson_completed"
      | "registration_click"
      | "promotion_shown"
      | "promotion_claimed",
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

  function claimPromotion() {
    if (!promotion) return;
    setAppliedPromotion(promotion as PromoBannerData);
    void track("promotion_claimed");
    try {
      window.sessionStorage.setItem("qastart:free-lesson-applied-promo", promotion.code);
    } catch {
      // The discount remains applied for this page visit if browser storage is blocked.
    }
    setPromoDialogOpen(false);
    toast.success("Скидка применена. Цена со скидкой появится после прохождения урока.");
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader showPublicNavigation={false} showLoginButton />
      <NewYearPromotionDialog
        open={promoDialogOpen}
        promotion={promotion as PromoBannerData | null}
        onOpenChange={setPromoDialogOpen}
        onClaim={claimPromotion}
        onCopy={() => {}}
        onShown={() => {
          void track("promotion_shown");
        }}
      />
      <FreeLessonRegistrationDialog
        open={registrationDialogOpen}
        onOpenChange={setRegistrationDialogOpen}
        initialPromoCode={appliedPromotion?.code}
        freeLessonVisitorId={completed ? (visitorId ?? undefined) : undefined}
      />
      <FreeLessonArchieWidget progress={lessonProgress} />
      <CompletionConfetti enabled={completed} storageKey={`free-lesson-${visitorId ?? "guest"}`} />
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
      <main className="mx-auto max-w-4xl px-4 pb-20 pt-8 sm:px-6 lg:pt-10">
        <div className="mx-auto max-w-3xl">
          <div className="rounded-2xl border border-primary/15 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-7">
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

          {completed && (
            <section className="relative isolate mt-8 overflow-hidden rounded-[30px] border border-primary/15 bg-gradient-to-br from-white via-[#f5f2ff] to-[#e9e5ff] p-5 text-center shadow-[0_20px_60px_rgba(54,28,255,.14)] sm:p-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-20 -top-20 z-0 h-56 w-56 rounded-full bg-primary/10 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -right-16 z-0 h-64 w-64 rounded-full bg-indigo-400/15 blur-3xl"
              />
              <div className="relative z-10">
                <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-800">
                  <CheckCircle2 className="h-5 w-5" /> Первый урок пройден
                </div>
                <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                  Отличное начало!
                </h2>
                <p className="mx-auto mt-2 max-w-xl text-slate-600">
                  Ты уже познакомился с тестированием. Создай аккаунт, чтобы сохранить прогресс и
                  продолжить обучение в личном кабинете.
                </p>
                <div className="mx-auto mt-5 flex w-fit flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl border border-primary/10 bg-white/85 px-4 py-3 text-sm shadow-sm sm:text-base">
                  {appliedPromotion ? (
                    <>
                      <span className="font-semibold text-slate-700">Скидка применена</span>
                      <span className="font-extrabold text-primary">
                        {formatRuble(appliedPromotion.totalKopecks)}
                      </span>
                      <span className="text-slate-500 line-through">
                        {formatRuble(appliedPromotion.priceKopecks)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-700">Полный курс</span>
                      <span className="font-extrabold text-primary">
                        {promotion ? formatRuble(promotion.priceKopecks) : "5 000 ₽"}
                      </span>
                      <span className="text-slate-500">Первый урок бесплатно</span>
                    </>
                  )}
                </div>
                <Button
                  type="button"
                  size="lg"
                  className="mx-auto mt-5 h-12 w-full max-w-md rounded-xl text-base font-bold shadow-lg shadow-primary/20 sm:h-14 sm:text-lg"
                  onClick={async () => {
                    if (visitorId) trackVkGoalOnce("free_lesson_registration_click", visitorId);
                    await track("registration_click");
                    await completionEventPromise.current;
                    setRegistrationDialogOpen(true);
                  }}
                >
                  Создать аккаунт и продолжить <ArrowRight className="h-4 w-4" />
                </Button>
                {appliedPromotion && (
                  <p className="mt-3 text-sm font-medium text-emerald-800">
                    Промокод {appliedPromotion.code} будет применён при регистрации.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
