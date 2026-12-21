/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getRolesForAccessToken, getUserIdForAccessToken } from "./admin-auth.server";
import { notifyAdminsCourseOrderPaymentReported } from "./notifications.server";
import { getPromotionPrice, getPromotionState } from "@/lib/promotions";

const tokenSchema = z.object({ accessToken: z.string().min(20).max(4096) });
type PublicPromotion = {
  code: string;
  name: string;
  title: string;
  subtitle: string;
  imagePath: string | null;
  discountType: "fixed" | "percent";
  expiresAt: string | null;
  priceKopecks: number;
  discountKopecks: number;
  totalKopecks: number;
};

export const getPublicCourseOffer = createServerFn({ method: "GET" }).handler(async () => {
  const db = supabaseAdmin as never as { from: (name: string) => any };
  const [
    { data: settings, error },
    { data: lessons, error: lessonError },
    { data: campaigns, error: campaignError },
  ] = await Promise.all([
    supabaseAdmin
      .from("commerce_settings" as never)
      .select("*")
      .eq("id", true)
      .maybeSingle(),
    supabaseAdmin.from("lessons").select("day_number,title,description").order("day_number"),
    db
      .from("promotion_codes")
      .select(
        "code,campaign_name,discount_type,discount_kopecks,discount_percent,starts_at,expires_at,enabled,banner_enabled,banner_title,banner_subtitle,banner_image_path,max_uses",
      )
      .eq("enabled", true)
      .eq("banner_enabled", true)
      .order("starts_at", { ascending: true }),
  ]);
  if (error) throw error;
  if (lessonError) throw lessonError;
  if (campaignError) throw campaignError;
  const offer = settings as unknown as Record<string, unknown> | null;
  const priceKopecks = Number(offer?.price_kopecks ?? 500000);
  const now = new Date();
  let promotion: PublicPromotion | null = null;
  for (const campaign of campaigns ?? []) {
    const terms = {
      enabled: campaign.enabled === true,
      startsAt: String(campaign.starts_at),
      expiresAt: campaign.expires_at ? String(campaign.expires_at) : null,
      discountType: campaign.discount_type as "fixed" | "percent",
      discountKopecks: Number(campaign.discount_kopecks),
      discountPercent: campaign.discount_percent == null ? null : Number(campaign.discount_percent),
    };
    if (getPromotionState(terms, now) !== "active") continue;
    if (campaign.max_uses != null) {
      const { count, error: usageError } = await db
        .from("promotion_code_applications")
        .select("user_id", { count: "exact", head: true })
        .eq("promo_code", campaign.code);
      if (usageError) throw usageError;
      if ((count ?? 0) >= Number(campaign.max_uses)) continue;
    }
    promotion = {
      code: String(campaign.code),
      name: String(campaign.campaign_name),
      title: String(campaign.banner_title),
      subtitle: String(campaign.banner_subtitle),
      imagePath: campaign.banner_image_path ? String(campaign.banner_image_path) : null,
      discountType: terms.discountType,
      expiresAt: terms.expiresAt,
      ...getPromotionPrice(priceKopecks, terms),
    } as PublicPromotion;
    break;
  }
  return {
    registrationEnabled: offer?.registration_enabled === true,
    trialEnabled: offer?.trial_enabled === true,
    title: String(
      offer?.title ?? "Попробуй профессию тестировщика за 14 дней с личным наставником.",
    ),
    description: String(offer?.description ?? "Первый урок бесплатно после регистрации."),
    benefits: Array.isArray(offer?.benefits) ? (offer.benefits as string[]) : [],
    priceKopecks,
    promotion,
    paymentEnabled: offer?.payment_enabled === true,
    trialDays: Array.isArray(offer?.trial_days)
      ? (offer.trial_days as unknown[])
          .map(Number)
          .filter((day) => Number.isInteger(day) && day >= 1 && day <= 14)
          .sort((left, right) => left - right)
      : [],
    lessons: lessons ?? [],
  };
});

const promotionCodeInput = z.object({ code: z.string().trim().min(2).max(40) });

export const getPublicPromotionQuote = createServerFn({ method: "POST" })
  .inputValidator((data) => promotionCodeInput.parse(data))
  .handler(async ({ data }) => {
    const db = supabaseAdmin as never as { from: (name: string) => any };
    const [{ data: settings, error: settingsError }, { data: promotion, error: promotionError }] =
      await Promise.all([
        db.from("commerce_settings").select("price_kopecks").eq("id", true).maybeSingle(),
        db
          .from("promotion_codes")
          .select(
            "code,campaign_name,discount_type,discount_kopecks,discount_percent,starts_at,expires_at,enabled,max_uses",
          )
          .eq("code", data.code.toUpperCase())
          .maybeSingle(),
      ]);
    if (settingsError) throw settingsError;
    if (promotionError) throw promotionError;
    if (!promotion) return { valid: false as const, reason: "Промокод не найден" };

    const terms = {
      enabled: promotion.enabled === true,
      startsAt: String(promotion.starts_at),
      expiresAt: promotion.expires_at ? String(promotion.expires_at) : null,
      discountType: promotion.discount_type as "fixed" | "percent",
      discountKopecks: Number(promotion.discount_kopecks),
      discountPercent:
        promotion.discount_percent == null ? null : Number(promotion.discount_percent),
    };
    const state = getPromotionState(terms);
    if (state !== "active") {
      return {
        valid: false as const,
        reason:
          state === "scheduled"
            ? "Акция ещё не началась"
            : state === "expired"
              ? "Срок действия промокода закончился"
              : "Промокод отключён",
      };
    }

    const priceKopecks = Number(settings?.price_kopecks ?? 500000);
    if (promotion.max_uses != null) {
      const { count, error } = await db
        .from("promotion_code_applications")
        .select("user_id", { count: "exact", head: true })
        .eq("promo_code", promotion.code);
      if (error) throw error;
      if ((count ?? 0) >= Number(promotion.max_uses))
        return { valid: false as const, reason: "Лимит применений промокода исчерпан" };
    }
    return {
      valid: true as const,
      code: String(promotion.code),
      campaignName: String(promotion.campaign_name),
      expiresAt: terms.expiresAt,
      ...getPromotionPrice(priceKopecks, terms),
    };
  });

export const getAdminCommerceData = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const roles = await getRolesForAccessToken(data.accessToken);
    if (!roles.includes("admin")) throw new Error("Недостаточно прав");
    const [
      { data: settings, error },
      { data: orders, error: ordersError, count: orderCount },
      { count: awaitingCount, error: awaitingCountError },
      { count: paidCount, error: paidCountError },
      { data: lessons, error: lessonsError },
    ] = await Promise.all([
      (supabaseAdmin as never as { from: (name: string) => any })
        .from("commerce_settings")
        .select("*")
        .eq("id", true)
        .single(),
      (supabaseAdmin as never as { from: (name: string) => any })
        .from("course_orders")
        .select(
          "id,order_number,user_id,status,format,price_kopecks,discount_kopecks,total_kopecks,promo_code,payment_details,admin_comment,bank_reference,created_at,reported_at,paid_at,reviewed_by,admin_recorded,access_revoked_at,access_revoked_by",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(0, 999),
      (supabaseAdmin as never as { from: (name: string) => any })
        .from("course_orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "awaiting_confirmation"),
      (supabaseAdmin as never as { from: (name: string) => any })
        .from("course_orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "paid"),
      supabaseAdmin.from("lessons").select("day_number").order("day_number"),
    ]);
    if (error) throw error;
    if (ordersError) throw ordersError;
    if (awaitingCountError) throw awaitingCountError;
    if (paidCountError) throw paidCountError;
    if (lessonsError) throw lessonsError;
    const db = supabaseAdmin as never as { from: (name: string) => any };
    const { data: promotions, error: promotionsError } = await db
      .from("promotion_codes")
      .select("*")
      .order("updated_at", { ascending: false });
    if (promotionsError) throw promotionsError;
    const promotionStats = await Promise.all(
      (promotions ?? []).map(async (promotion: Record<string, any>) => {
        const [applications, redemptions] = await Promise.all([
          db
            .from("promotion_code_applications")
            .select("user_id", { count: "exact", head: true })
            .eq("promo_code", promotion.code),
          db
            .from("promotion_redemptions")
            .select("discount_kopecks,status", { count: "exact" })
            .eq("promo_code", promotion.code),
        ]);
        if (applications.error) throw applications.error;
        if (redemptions.error) throw redemptions.error;
        return {
          ...promotion,
          applied_users: applications.count ?? 0,
          paid_orders: (redemptions.data ?? []).filter((row: any) => row.status === "paid").length,
          discount_total_kopecks: (redemptions.data ?? [])
            .filter((row: any) => row.status === "paid")
            .reduce((sum: number, row: any) => sum + Number(row.discount_kopecks), 0),
          redemption_count: redemptions.count ?? 0,
        };
      }),
    );
    const allOrders = [...(orders ?? [])];
    for (let offset = allOrders.length; offset < (orderCount ?? allOrders.length); offset += 1000) {
      const { data: nextOrders, error: nextOrdersError } = await (
        supabaseAdmin as never as { from: (name: string) => any }
      )
        .from("course_orders")
        .select(
          "id,order_number,user_id,status,format,price_kopecks,discount_kopecks,total_kopecks,promo_code,payment_details,admin_comment,bank_reference,created_at,reported_at,paid_at,reviewed_by,admin_recorded,access_revoked_at,access_revoked_by",
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(offset, offset + 999);
      if (nextOrdersError) throw nextOrdersError;
      if (!nextOrders?.length) break;
      allOrders.push(...nextOrders);
    }
    const userIds: string[] = Array.from(
      new Set<string>(
        allOrders.flatMap(
          (order: {
            user_id: string | null;
            reviewed_by: string | null;
            access_revoked_by: string | null;
          }) =>
            [order.user_id, order.reviewed_by, order.access_revoked_by].filter((id): id is string =>
              Boolean(id),
            ),
        ),
      ),
    );
    const { data: profiles, error: profilesError } = userIds.length
      ? await supabaseAdmin.from("profiles").select("id,full_name,login").in("id", userIds)
      : { data: [], error: null };
    if (profilesError) throw profilesError;
    const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
    return {
      settings,
      counts: {
        total: orderCount ?? allOrders.length,
        awaitingConfirmation: awaitingCount ?? 0,
        paid: paidCount ?? 0,
      },
      lessonDays: [...new Set((lessons ?? []).map((lesson) => lesson.day_number))],
      promotions: promotionStats,
      orders: allOrders.map(
        (order: {
          user_id: string | null;
          reviewed_by: string | null;
          access_revoked_by: string | null;
        }) => ({
          ...order,
          student: order.user_id ? (profileById.get(order.user_id) ?? null) : null,
          reviewer: order.reviewed_by ? (profileById.get(order.reviewed_by) ?? null) : null,
          accessRevoker: order.access_revoked_by
            ? (profileById.get(order.access_revoked_by) ?? null)
            : null,
        }),
      ),
    };
  });

const promotionAdminInput = tokenSchema.extend({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((value) => value.toUpperCase()),
  campaignName: z.string().trim().min(2).max(120),
  discountType: z.enum(["fixed", "percent"]),
  discountKopecks: z.number().int().min(1).max(100000000),
  discountPercent: z.number().int().min(1).max(99).nullable(),
  startsAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }).nullable(),
  enabled: z.boolean(),
  bannerEnabled: z.boolean(),
  bannerTitle: z.string().trim().max(180),
  bannerSubtitle: z.string().trim().max(240),
  bannerImagePath: z.string().trim().max(500).nullable(),
  maxUses: z.number().int().positive().nullable(),
});

export const savePromotionCode = createServerFn({ method: "POST" })
  .inputValidator((data) => promotionAdminInput.parse(data))
  .handler(async ({ data }) => {
    const roles = await getRolesForAccessToken(data.accessToken);
    if (!roles.includes("admin")) throw new Error("Недостаточно прав");
    if (data.discountType === "fixed" && data.discountPercent !== null)
      throw new Error("Для фиксированной скидки не задаётся процент");
    if (data.discountType === "percent" && data.discountPercent === null)
      throw new Error("Укажи размер скидки в процентах");
    if (data.expiresAt && Date.parse(data.expiresAt) <= Date.parse(data.startsAt))
      throw new Error("Дата окончания должна быть позже даты начала");
    const db = supabaseAdmin as never as { from: (name: string) => any };
    const { error } = await db.from("promotion_codes").upsert({
      code: data.code,
      campaign_name: data.campaignName,
      discount_type: data.discountType,
      discount_kopecks: data.discountType === "fixed" ? data.discountKopecks : 1,
      discount_percent: data.discountType === "percent" ? data.discountPercent : null,
      starts_at: data.startsAt,
      expires_at: data.expiresAt,
      enabled: data.enabled,
      banner_enabled: data.bannerEnabled,
      banner_title: data.bannerTitle,
      banner_subtitle: data.bannerSubtitle,
      banner_image_path: data.bannerImagePath,
      max_uses: data.maxUses,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return { saved: true };
  });

export const uploadPromotionIllustration = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    tokenSchema
      .extend({
        fileName: z.string().trim().min(1).max(160),
        contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
        base64: z.string().min(1).max(7_000_000),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const roles = await getRolesForAccessToken(data.accessToken);
    if (!roles.includes("admin")) throw new Error("Недостаточно прав");
    const bytes = Buffer.from(data.base64.replace(/^data:[^;]+;base64,/, ""), "base64");
    if (bytes.length > 5 * 1024 * 1024) throw new Error("Размер файла не должен превышать 5 МБ");
    const extension = data.contentType === "image/jpeg" ? "jpg" : data.contentType.slice(6);
    const path = `${crypto.randomUUID()}.${extension}`;
    const { error } = await supabaseAdmin.storage.from("promotion-assets").upload(path, bytes, {
      contentType: data.contentType,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) throw error;
    const { data: url } = supabaseAdmin.storage.from("promotion-assets").getPublicUrl(path);
    return { path: url.publicUrl };
  });

export const updateCommerceSettings = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    tokenSchema
      .extend({
        trialDays: z.array(z.number().int().min(1).max(14)).min(1).max(14),
        priceKopecks: z.number().int().min(1).max(100000000),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const [userId, roles] = await Promise.all([
      getUserIdForAccessToken(data.accessToken),
      getRolesForAccessToken(data.accessToken),
    ]);
    if (!roles.includes("admin")) throw new Error("Недостаточно прав");
    const { error } = await supabaseAdmin.from("commerce_settings" as never).upsert({
      id: true,
      trial_days: data.trialDays,
      price_kopecks: data.priceKopecks,
      updated_at: new Date().toISOString(),
    } as never);
    if (error) throw error;
    await supabaseAdmin
      .from("commerce_audit" as never)
      .insert({ actor_id: userId, action: "offer_settings_updated" } as never);
    return { saved: true };
  });

const orderInput = tokenSchema.extend({
  requestId: z.string().uuid(),
  format: z.enum(["individual", "group"]),
  legalVersion: z.string().uuid(),
  acceptedTerms: z.literal(true),
  promoCode: z.string().trim().max(40).optional(),
});

export const createCourseOrder = createServerFn({ method: "POST" })
  .inputValidator((data) => orderInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const [{ data: settings, error: settingsError }, { data: legal, error: legalError }] =
      await Promise.all([
        (supabaseAdmin as never as { from: (name: string) => any })
          .from("commerce_settings")
          .select(
            "payment_enabled,price_kopecks,approved_legal_version,qr_path,recipient,payment_instructions",
          )
          .eq("id", true)
          .single(),
        (supabaseAdmin as never as { from: (name: string) => any })
          .from("legal_versions")
          .select("id,approved_at")
          .eq("id", data.legalVersion)
          .single(),
      ]);
    if (settingsError) throw settingsError;
    if (legalError) throw legalError;
    if (
      !settings.payment_enabled ||
      !settings.qr_path ||
      !settings.recipient?.trim() ||
      !settings.payment_instructions?.trim()
    )
      throw new Error("Оплата пока не настроена");
    if (settings.approved_legal_version !== legal.id || !legal.approved_at)
      throw new Error("Условия оплаты обновились. Обнови страницу и ознакомься с ними ещё раз.");
    const { data: enrollment, error: enrollmentError } = await (
      supabaseAdmin as never as { from: (name: string) => any }
    )
      .from("course_enrollments")
      .select("kind,status")
      .eq("user_id", userId)
      .single();
    if (enrollmentError) throw enrollmentError;
    if (enrollment.kind !== "trial" || enrollment.status !== "trial")
      throw new Error("Для аккаунта уже создано зачисление или обучение активировано");
    const { data: order, error } = await (
      supabaseAdmin as never as {
        rpc: (name: string, args: Record<string, unknown>) => any;
      }
    ).rpc("create_course_order_with_promo", {
      p_user_id: userId,
      p_request_id: data.requestId,
      p_format: data.format,
      p_legal_version: legal.id,
      p_promo_code: data.promoCode?.trim().toUpperCase() || null,
    });
    if (error) throw error;
    return order;
  });

export const reportCoursePayment = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    tokenSchema
      .extend({ orderId: z.string().uuid(), details: z.string().trim().min(1).max(1000) })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const { data: order, error } = await (supabaseAdmin as never as { from: (name: string) => any })
      .from("course_orders")
      .update({
        status: "awaiting_confirmation",
        payment_details: data.details,
        reported_at: new Date().toISOString(),
      })
      .eq("id", data.orderId)
      .eq("user_id", userId)
      .eq("status", "awaiting_payment")
      .select("id,total_kopecks")
      .maybeSingle();
    if (error) throw error;
    if (!order) throw new Error("Платёж уже отправлен на проверку или заказ не найден");
    try {
      const { data: profile, error: profileError } = await supabaseAdmin
        .from("profiles")
        .select("full_name,login")
        .eq("id", userId)
        .maybeSingle();
      if (profileError) throw profileError;
      await notifyAdminsCourseOrderPaymentReported({
        orderId: order.id,
        userId,
        studentName: profile?.full_name?.trim() || "Студент",
        login: profile?.login || "—",
        priceKopecks: Number(order.total_kopecks),
      });
    } catch (notificationError) {
      console.error(
        "Не удалось уведомить администраторов о сообщении об оплате",
        notificationError,
      );
    }
    return { submitted: true };
  });

export const confirmCoursePayment = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.extend({ orderId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const [actorId, roles] = await Promise.all([
      getUserIdForAccessToken(data.accessToken),
      getRolesForAccessToken(data.accessToken),
    ]);
    if (!roles.includes("admin")) throw new Error("Недостаточно прав");
    const { data: order, error } = await (
      supabaseAdmin as never as { rpc: (name: string, args: Record<string, unknown>) => any }
    ).rpc("confirm_course_order", { p_order_id: data.orderId, p_actor_id: actorId });
    if (error) throw error;
    return order;
  });

export const rejectCoursePayment = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    tokenSchema
      .extend({ orderId: z.string().uuid(), reason: z.string().trim().min(1).max(500) })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const [actorId, roles] = await Promise.all([
      getUserIdForAccessToken(data.accessToken),
      getRolesForAccessToken(data.accessToken),
    ]);
    if (!roles.includes("admin")) throw new Error("Недостаточно прав");
    const { data: order, error } = await (supabaseAdmin as never as { from: (name: string) => any })
      .from("course_orders")
      .update({ status: "rejected", admin_comment: data.reason, reviewed_by: actorId })
      .eq("id", data.orderId)
      .eq("status", "awaiting_confirmation")
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!order) throw new Error("Платёж уже обработан или заказ не найден");
    const { error: auditError } = await (supabaseAdmin as never as { from: (name: string) => any })
      .from("commerce_audit")
      .insert({
        actor_id: actorId,
        action: "payment_rejected",
        subject_id: data.orderId,
        details: { reason: data.reason },
      });
    if (auditError) throw auditError;
    return { rejected: true };
  });
