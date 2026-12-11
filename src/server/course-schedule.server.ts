/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { courseDay, lessonOpensAt } from "@/lib/course-schedule";

export async function getCourseScheduleForUser(userId: string, now = new Date()) {
  const [
    { data: profile, error: profileError },
    { data: adminRole, error: roleError },
    { data: enrollment, error: enrollmentError },
    { data: commerceSettings, error: settingsError },
    { data: authUser, error: authError },
    { data: paidOrders, error: paidOrdersError },
  ] = await Promise.all([
    supabaseAdmin.from("profiles").select("course_start_at").eq("id", userId).maybeSingle(),
    supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle(),
    (supabaseAdmin as never as { from: (name: string) => any })
      .from("course_enrollments")
      .select("kind,status,starts_at,access_until,order_id")
      .eq("user_id", userId)
      .maybeSingle(),
    (supabaseAdmin as never as { from: (name: string) => any })
      .from("commerce_settings")
      .select("registration_enabled,trial_enabled,trial_days,price_kopecks")
      .eq("id", true)
      .maybeSingle(),
    supabaseAdmin.auth.admin.getUserById(userId),
    (supabaseAdmin as never as { from: (name: string) => any })
      .from("course_orders")
      .select("id,admin_recorded,access_revoked_at")
      .eq("user_id", userId)
      .eq("status", "paid"),
  ]);
  if (profileError) throw profileError;
  if (roleError) throw roleError;
  if (enrollmentError) throw enrollmentError;
  if (settingsError) throw settingsError;
  if (authError) throw authError;
  if (paidOrdersError) throw paidOrdersError;
  if (!profile) throw new Error("Профиль ученика не найден");
  const courseStartAt =
    enrollment?.kind === "legacy" ? profile.course_start_at : (enrollment?.starts_at ?? null);
  const isTrial = enrollment?.kind === "trial" && enrollment.status === "trial";
  const emailConfirmed = Boolean(authUser.user?.email_confirmed_at);
  const hasFullAccess =
    enrollment?.status !== "revoked" &&
    (paidOrders ?? []).some(
      (order: any) =>
        !order.access_revoked_at && (order.id === enrollment?.order_id || order.admin_recorded),
    );
  return {
    courseStartAt,
    currentDay: hasFullAccess
      ? 14
      : isTrial &&
          emailConfirmed &&
          commerceSettings?.registration_enabled &&
          commerceSettings?.trial_enabled
        ? 1
        : courseDay(courseStartAt, now),
    isAdmin: Boolean(adminRole),
    enrollmentKind: enrollment?.kind ?? null,
    enrollmentStatus: enrollment?.status ?? null,
    hasFullAccess,
    accessUntil: enrollment?.access_until ?? null,
    emailConfirmed,
    trialEnabled: commerceSettings?.trial_enabled === true,
    registrationEnabled: commerceSettings?.registration_enabled === true,
    trialDays: commerceSettings?.trial_days ?? [],
    coursePriceKopecks: commerceSettings?.price_kopecks ?? 500000,
  };
}

export async function getLessonScheduleAccess(userId: string, dayNumber: number, now = new Date()) {
  const schedule = await getCourseScheduleForUser(userId, now);
  const opensAt = schedule.courseStartAt ? lessonOpensAt(schedule.courseStartAt, dayNumber) : null;
  return {
    ...schedule,
    opensAt,
    allowed:
      schedule.isAdmin ||
      (schedule.hasFullAccess && dayNumber >= 1 && dayNumber <= 14) ||
      (schedule.enrollmentKind === "trial"
        ? schedule.enrollmentStatus === "trial" &&
          schedule.emailConfirmed &&
          schedule.registrationEnabled &&
          schedule.trialEnabled &&
          schedule.trialDays.includes(dayNumber)
        : schedule.currentDay >= dayNumber &&
          dayNumber >= 1 &&
          (!schedule.accessUntil || nowBefore(schedule.accessUntil, now))),
  };
}

function nowBefore(value: string, now: Date) {
  return Date.parse(value) > now.getTime();
}

export async function assertLessonScheduleAccess(userId: string, dayNumber: number) {
  const access = await getLessonScheduleAccess(userId, dayNumber);
  if (!access.allowed) throw new Error("Урок пока недоступен по расписанию обучения");
  return access;
}
