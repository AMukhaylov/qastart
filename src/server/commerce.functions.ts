/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getRolesForAccessToken, getUserIdForAccessToken } from "./admin-auth.server";
import { notifyAdminsCourseOrderPaymentReported } from "./notifications.server";

const tokenSchema = z.object({ accessToken: z.string().min(20).max(4096) });

export const getPublicCourseOffer = createServerFn({ method: "GET" }).handler(async () => {
  const [{ data: settings, error }, { data: lessons, error: lessonError }] = await Promise.all([
    supabaseAdmin
      .from("commerce_settings" as never)
      .select("*")
      .eq("id", true)
      .maybeSingle(),
    supabaseAdmin.from("lessons").select("day_number,title,description").order("day_number"),
  ]);
  if (error) throw error;
  if (lessonError) throw lessonError;
  const offer = settings as unknown as Record<string, unknown> | null;
  return {
    registrationEnabled: offer?.registration_enabled === true,
    trialEnabled: offer?.trial_enabled === true,
    title: String(
      offer?.title ?? "Попробуй профессию тестировщика за 14 дней с личным наставником.",
    ),
    description: String(offer?.description ?? "Первый урок бесплатно после регистрации."),
    benefits: Array.isArray(offer?.benefits) ? (offer.benefits as string[]) : [],
    priceKopecks: Number(offer?.price_kopecks ?? 500000),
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
          "id,order_number,user_id,status,format,price_kopecks,discount_kopecks,total_kopecks,payment_details,admin_comment,bank_reference,created_at,reported_at,paid_at,reviewed_by,admin_recorded,access_revoked_at,access_revoked_by",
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
    const allOrders = [...(orders ?? [])];
    for (let offset = allOrders.length; offset < (orderCount ?? allOrders.length); offset += 1000) {
      const { data: nextOrders, error: nextOrdersError } = await (
        supabaseAdmin as never as { from: (name: string) => any }
      )
        .from("course_orders")
        .select(
          "id,order_number,user_id,status,format,price_kopecks,discount_kopecks,total_kopecks,payment_details,admin_comment,bank_reference,created_at,reported_at,paid_at,reviewed_by,admin_recorded,access_revoked_at,access_revoked_by",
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
    let discount = 0;
    let promoCode: string | null = null;
    if (data.promoCode) {
      promoCode = data.promoCode.toUpperCase();
      const { data: promo, error } = await (
        supabaseAdmin as never as { from: (name: string) => any }
      )
        .from("promotion_codes")
        .select("discount_kopecks,expires_at,enabled")
        .eq("code", promoCode)
        .maybeSingle();
      if (error) throw error;
      if (!promo?.enabled || (promo.expires_at && Date.parse(promo.expires_at) <= Date.now()))
        throw new Error("Промокод недействителен");
      discount = Math.min(promo.discount_kopecks, settings.price_kopecks - 1);
    }
    const { data: order, error } = await (supabaseAdmin as never as { from: (name: string) => any })
      .from("course_orders")
      .upsert(
        {
          user_id: userId,
          request_id: data.requestId,
          status: "awaiting_payment",
          format: data.format,
          price_kopecks: settings.price_kopecks,
          discount_kopecks: discount,
          promo_code: promoCode,
          legal_version: legal.id,
          terms_accepted_at: new Date().toISOString(),
        },
        { onConflict: "user_id,request_id", ignoreDuplicates: true },
      )
      .select("id,order_number,status,price_kopecks,discount_kopecks,total_kopecks,created_at")
      .maybeSingle();
    if (error) throw error;
    if (order) return order;
    const { data: existing, error: fetchError } = await (
      supabaseAdmin as never as { from: (name: string) => any }
    )
      .from("course_orders")
      .select("id,order_number,status,price_kopecks,discount_kopecks,total_kopecks,created_at")
      .eq("user_id", userId)
      .eq("request_id", data.requestId)
      .single();
    if (fetchError) throw fetchError;
    return existing;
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
