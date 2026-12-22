/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getAvatarPresetById } from "@/lib/avatar-presets";
import { getUserIdForAccessToken } from "./admin-auth.server";
import { getCourseScheduleForUser } from "./course-schedule.server";
import { getPromotionPrice, getPromotionState } from "@/lib/promotions";

const updatePresetAvatarInput = z.object({
  accessToken: z.string().min(20),
  presetId: z.string().min(1),
});

const profileAccessInput = z.object({ accessToken: z.string().min(20) });
const updateProfileNameInput = z.object({
  accessToken: z.string().min(20),
  firstName: z.string().trim().min(1, "Укажи имя").max(80),
  lastName: z.string().trim().max(80).optional().default(""),
});

export const updateProfileNameForCurrentUser = createServerFn({ method: "POST" })
  .inputValidator((data) => updateProfileNameInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const fullName = [data.firstName, data.lastName].filter(Boolean).join(" ");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ full_name: fullName })
      .eq("id", userId);

    if (error) throw error;
    return { full_name: fullName };
  });

export const getProfileCourseAccess = createServerFn({ method: "POST" })
  .inputValidator((data) => profileAccessInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const schedule = await getCourseScheduleForUser(userId);
    const db = supabaseAdmin as never as { from: (name: string) => any };
    const { data: requests, error: paymentError } = await db
      .from("course_payment_requests")
      .select("status,price_kopecks,discount_kopecks,total_kopecks,promo_code")
      .eq("user_id", userId)
      .in("status", ["awaiting_confirmation", "confirmed", "rejected"])
      .order("created_at", { ascending: false })
      .limit(1);
    if (paymentError) throw paymentError;
    const { data: promoApplications, error: promoApplicationsError } = await db
      .from("promotion_code_applications")
      .select("promo_code")
      .eq("user_id", userId)
      .order("applied_at", { ascending: false })
      .limit(1);
    if (promoApplicationsError) throw promoApplicationsError;
    const courseEnrollment = ["individual", "group"].includes(schedule.enrollmentKind ?? "");
    const enrollmentStatus = schedule.enrollmentStatus;
    const fullCourseAccess =
      schedule.hasFullAccess ||
      (courseEnrollment && enrollmentStatus === "pending_start") ||
      (courseEnrollment &&
        ["active", "completed"].includes(enrollmentStatus ?? "") &&
        Boolean(schedule.accessUntil && Date.parse(schedule.accessUntil) > Date.now())) ||
      (schedule.enrollmentKind === "legacy" &&
        ["active", "completed"].includes(enrollmentStatus ?? ""));

    const request = requests?.[0] ?? null;
    const lockedPrice =
      request?.status === "awaiting_confirmation" || request?.status === "confirmed";
    const priceKopecks = Number(
      (lockedPrice ? request?.price_kopecks : null) ?? schedule.coursePriceKopecks,
    );
    let discountKopecks = lockedPrice ? Number(request?.discount_kopecks ?? 0) : 0;
    let promoCode = lockedPrice ? (request?.promo_code ?? null) : null;
    let totalKopecks = lockedPrice ? Number(request?.total_kopecks ?? priceKopecks) : priceKopecks;
    if (!lockedPrice && promoApplications?.[0]?.promo_code) {
      const appliedCode = promoApplications[0].promo_code as string;
      const { data: promo, error: promoError } = await db
        .from("promotion_codes")
        .select("code,enabled,starts_at,expires_at,discount_type,discount_kopecks,discount_percent")
        .eq("code", appliedCode)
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
    return {
      fullCourseAccess,
      paymentStatus: request?.status ?? null,
      priceKopecks,
      discountKopecks,
      totalKopecks,
      promoCode,
    };
  });

export const updatePresetAvatarForCurrentUser = createServerFn({ method: "POST" })
  .inputValidator((data) => updatePresetAvatarInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const preset = getAvatarPresetById(data.presetId);

    if (!preset) {
      throw new Error("Аватар не найден");
    }

    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ avatar_url: preset.imageUrl })
      .eq("id", userId);

    if (error) throw error;

    return { avatar_url: preset.imageUrl };
  });
