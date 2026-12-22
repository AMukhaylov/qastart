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
          const id = getActivityVisitorId(window.sessionStorage);
          setVisitorId(id);
          void recordFreeLessonEvent({
            data: { visitorId: id, eventType: "lesson_completed" },
          }).catch(() => {});
        } catch {
          // Lesson completion should still be shown if browser storage is unavailable.
        }
        return;
      }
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

  function claimPromotion() {
    if (!promotion) return;
    setAppliedPromotion(promotion as PromoBannerData);
    try {
      window.localStorage.setItem(
        "qastart:newyear-promo-snooze",
        String(Date.now() + 24 * 60 * 60 * 1000),
      );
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
      <FreeLessonRegistrationDialog
        open={registrationDialogOpen}
        onOpenChange={setRegistrationDialogOpen}
        initialPromoCode={appliedPromotion?.code}
      />
      <FreeLessonArchieWidget progress={lessonProgress} />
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
                type="button"
                variant="secondary"
                size="lg"
                className="mt-6 bg-white text-primary hover:bg-white/90"
                onClick={async () => {
                  await track("registration_click");
                  setRegistrationDialogOpen(true);
                }}
              >
                Зарегистрироваться и продолжить <ArrowRight className="h-4 w-4" />
              </Button>
              <p className="mt-3 text-sm text-primary-foreground/75">
                {appliedPromotion ? (
                  <>
                    Скидка применена: полный индивидуальный курс —{" "}
                    <span className="font-bold text-white">
                      {formatRuble(appliedPromotion.totalKopecks)}
                    </span>{" "}
                    вместо{" "}
                    <span className="line-through">
                      {formatRuble(appliedPromotion.priceKopecks)}
                    </span>
                    .
                  </>
                ) : (
                  "Первый урок бесплатный · полный индивидуальный курс — 5 000 ₽"
                )}
              </p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
