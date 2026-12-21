/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getUserIdForAccessToken } from "./admin-auth.server";
import { getCourseScheduleForUser } from "./course-schedule.server";
import { buildHomeworkSnapshots, countHomeworkTimings } from "@/lib/course-homework";
import { getAvailableCourseDay } from "@/lib/lesson-sequence";
import { getPromotionPrice, getPromotionState } from "@/lib/promotions";

const accessInput = z.object({ accessToken: z.string().min(20) });

export const getStudentDashboardData = createServerFn({ method: "POST" })
  .inputValidator((data) => accessInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const schedulePromise = getCourseScheduleForUser(userId);
    const [
      { data: lessons, error: lessonsError },
      { data: progress, error: progressError },
      { data: homework, error: homeworkError },
      { data: homeworkBlocks, error: homeworkBlocksError },
      { data: sqlSandboxAttempts, error: sqlSandboxAttemptsError },
      { data: certificate, error: certificateError },
      { data: profile, error: profileError },
      { data: passedFinalQuizAttempts, error: passedFinalQuizError },
      { data: paymentRequests, error: paymentRequestsError },
      { data: promoApplications, error: promoApplicationsError },
    ] = await Promise.all([
      supabaseAdmin
        .from("lessons")
        .select("id,day_number,title,description,homework_md")
        .order("day_number"),
      supabaseAdmin
        .from("lesson_progress")
        .select("lesson_id,completed,completed_at")
        .eq("user_id", userId)
        .eq("completed", true),
      supabaseAdmin
        .from("homework_submissions")
        .select("id,lesson_id,status,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("lesson_blocks")
        .select("id,lesson_id,content")
        .eq("block_type", "homework"),
      supabaseAdmin
        .from("sql_sandbox_attempts")
        .select("lesson_id,block_id,task_id,passed,passed_at")
        .eq("user_id", userId),
      supabaseAdmin
        .from("certificates")
        .select(
          "certificate_number,verification_code,course_title,issued_at,mentor_name,revoked_at",
        )
        .eq("user_id", userId)
        .order("issued_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin.from("profiles").select("full_name,avatar_url").eq("id", userId).maybeSingle(),
      supabaseAdmin
        .from("quiz_attempts")
        .select("lesson_id")
        .eq("user_id", userId)
        .eq("passed", true),
      // The generated Supabase client types predate the additive commerce tables.
      (supabaseAdmin as never as { from: (name: string) => any })
        .from("course_payment_requests")
        .select("id,status,created_at,price_kopecks,discount_kopecks,total_kopecks,promo_code")
        .eq("user_id", userId)
        .in("status", ["awaiting_confirmation", "confirmed", "rejected"])
        .order("created_at", { ascending: false })
        .limit(1),
      (supabaseAdmin as never as { from: (name: string) => any })
        .from("promotion_code_applications")
        .select("promo_code")
        .eq("user_id", userId)
        .order("applied_at", { ascending: false })
        .limit(1),
    ]);
    for (const error of [
      lessonsError,
      progressError,
      homeworkError,
      homeworkBlocksError,
      sqlSandboxAttemptsError,
      certificateError,
      profileError,
      passedFinalQuizError,
      paymentRequestsError,
      promoApplicationsError,
    ]) {
      if (error) throw error;
    }
    const schedule = await schedulePromise;
    const request = paymentRequests?.[0] ?? null;
    const requestHasLockedPrice =
      request?.status === "awaiting_confirmation" || request?.status === "confirmed";
    let promoCode = requestHasLockedPrice ? (request?.promo_code ?? null) : null;
    const priceKopecks = Number(
      (requestHasLockedPrice ? request?.price_kopecks : null) ?? schedule.coursePriceKopecks,
    );
    let discountKopecks = requestHasLockedPrice ? Number(request?.discount_kopecks ?? 0) : 0;
    let totalKopecks = requestHasLockedPrice
      ? Number(request?.total_kopecks ?? priceKopecks)
      : priceKopecks;
    if (!requestHasLockedPrice && promoApplications?.[0]?.promo_code) {
      const promoCodeApplied = promoApplications[0].promo_code as string;
      const db = supabaseAdmin as never as { from: (name: string) => any };
      const { data: promo, error: promoError } = await db
        .from("promotion_codes")
        .select("code,enabled,starts_at,expires_at,discount_type,discount_kopecks,discount_percent")
        .eq("code", promoCodeApplied)
        .maybeSingle();
      if (promoError) throw promoError;
      if (
        promo &&
        getPromotionState({
          enabled: promo.enabled === true,
          startsAt: String(promo.starts_at),
          expiresAt: promo.expires_at ? String(promo.expires_at) : null,
          discountType: promo.discount_type,
          discountKopecks: Number(promo.discount_kopecks),
          discountPercent: promo.discount_percent == null ? null : Number(promo.discount_percent),
        }) === "active"
      ) {
        const quote = getPromotionPrice(priceKopecks, {
          enabled: true,
          startsAt: String(promo.starts_at),
          expiresAt: promo.expires_at ? String(promo.expires_at) : null,
          discountType: promo.discount_type,
          discountKopecks: Number(promo.discount_kopecks),
          discountPercent: promo.discount_percent == null ? null : Number(promo.discount_percent),
        });
        promoCode = promo.code;
        discountKopecks = quote.discountKopecks;
        totalKopecks = priceKopecks - discountKopecks;
      }
    }
    const homeworkSnapshots = buildHomeworkSnapshots({
      lessons: lessons ?? [],
      courseStartAt: schedule.courseStartAt,
      progress: progress ?? [],
      submissions: (homework ?? []).map((submission) => ({
        ...submission,
        id: submission.id,
      })),
      homeworkBlocks: homeworkBlocks ?? [],
      sqlAttempts: sqlSandboxAttempts ?? [],
    });
    const allowedLessonIds = new Set(
      (lessons ?? [])
        .filter((lesson) => schedule.isAdmin || lesson.day_number <= schedule.currentDay)
        .map((lesson) => lesson.id),
    );
    const completedIds = new Set((progress ?? []).map((item) => item.lesson_id));
    const availableDay = schedule.isAdmin
      ? 14
      : getAvailableCourseDay(schedule.currentDay, lessons ?? [], completedIds);
    return {
      lessons: (lessons ?? []).map((lesson) =>
        allowedLessonIds.has(lesson.id) ? lesson : { ...lesson, homework_md: "" },
      ),
      progress: progress ?? [],
      courseStartAt: schedule.courseStartAt,
      currentDay: schedule.currentDay,
      availableDay,
      enrollmentKind: schedule.enrollmentKind,
      enrollmentStatus: schedule.enrollmentStatus,
      accessUntil: schedule.accessUntil,
      coursePriceKopecks: priceKopecks,
      courseDiscountKopecks: discountKopecks,
      courseTotalKopecks: totalKopecks,
      coursePromoCode: promoCode,
      homeworkSnapshots,
      homeworkCounts: countHomeworkTimings(homeworkSnapshots),
      finalQuizPassed: Boolean(
        lessons?.some(
          (lesson) =>
            lesson.day_number === 14 &&
            passedFinalQuizAttempts?.some((attempt) => attempt.lesson_id === lesson.id),
        ),
      ),
      homework: homework ?? [],
      homeworkBlocks: (homeworkBlocks ?? []).filter((block) =>
        allowedLessonIds.has(block.lesson_id),
      ),
      sqlSandboxAttempts: sqlSandboxAttempts ?? [],
      certificate: certificate ?? null,
      profile: profile ?? null,
      paymentRequest: request,
    };
  });
