/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getRolesForAccessToken,
  getUserIdForAccessToken,
  listAllAuthUsers,
} from "./admin-auth.server";
import { courseDate, courseDay, courseStartFromDate } from "@/lib/course-schedule";
import { buildHomeworkSnapshots, countHomeworkTimings } from "@/lib/course-homework";
import {
  notifyStudentPaymentConfirmed,
  notifyStudentPaymentRejected,
} from "./notifications.server";

const adminAccessInput = z.object({ accessToken: z.string().min(20) });
const studentIdInput = adminAccessInput.extend({ userId: z.string().uuid() });
const loginSchema = z
  .string()
  .trim()
  .min(3, "Логин должен содержать минимум 3 символа")
  .max(40)
  .regex(/^[a-zA-Z0-9_]+$/, "Используйте латинские буквы, цифры и _");
const passwordSchema = z.string().min(10, "Пароль должен содержать минимум 10 символов").max(72);
const nameSchema = z.string().trim().min(1, "Введите имя").max(60);
const lastNameSchema = z
  .string()
  .trim()
  .max(60, "Фамилия должна содержать не более 60 символов")
  .optional()
  .default("");

function validateStudentInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const issue = result.error.issues[0];
  if (issue?.path[0] === "lastName") {
    throw new Error(
      issue.code === "too_big"
        ? "Фамилия должна содержать не более 60 символов"
        : "Укажите фамилию текстом или оставьте поле пустым",
    );
  }
  throw new Error(issue?.message ?? "Проверьте введённые данные");
}

const createStudentInput = adminAccessInput.extend({
  firstName: nameSchema,
  lastName: lastNameSchema,
  login: loginSchema,
  password: passwordSchema,
  courseStartDate: z.string().nullable().optional(),
});
const updateStudentInput = studentIdInput.extend({
  firstName: nameSchema,
  lastName: lastNameSchema,
  login: loginSchema,
  password: passwordSchema.optional().or(z.literal("")),
  courseStartDate: z.string().nullable().optional(),
});
const blockStudentInput = studentIdInput.extend({ blocked: z.boolean() });

const UPPERCASE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWERCASE = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const LOGIN_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function sample(chars: string) {
  return chars[crypto.getRandomValues(new Uint32Array(1))[0] % chars.length];
}

function randomHex(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function generateStudentPassword() {
  const chars = [sample(UPPERCASE), sample(LOWERCASE), sample(DIGITS)];
  const all = UPPERCASE + LOWERCASE + DIGITS;
  while (chars.length < 12) chars.push(sample(all));
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const other = crypto.getRandomValues(new Uint32Array(1))[0] % (index + 1);
    [chars[index], chars[other]] = [chars[other], chars[index]];
  }
  return chars.join("");
}

async function makeUniqueStudentLogin(seed = "qastart") {
  const normalized =
    seed
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")
      .slice(0, 22) || "qastart";
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `${normalized}_${Array.from({ length: 4 }, () => sample(DIGITS)).join("")}`;
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("login", candidate)
      .maybeSingle();
    if (error) throw error;
    if (!data) return candidate;
  }
  return `${normalized}_${randomHex(4)}`;
}

async function assertAdmin(accessToken: string) {
  const roles = await getRolesForAccessToken(accessToken);
  if (!roles.includes("admin")) throw new Error("Недостаточно прав");
  return getUserIdForAccessToken(accessToken);
}

async function assertAvailableLogin(login: string, exceptUserId?: string) {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .ilike("login", login)
    .maybeSingle();
  if (error) throw error;
  if (data && data.id !== exceptUserId) throw new Error("Этот логин уже занят");
}

export const generateAdminStudentCredentials = createServerFn({ method: "POST" })
  .inputValidator((data) => adminAccessInput.parse(data))
  .handler(async ({ data }) => {
    await assertAdmin(data.accessToken);
    return { login: await makeUniqueStudentLogin(), password: generateStudentPassword() };
  });

export const listAdminStudentsAuth = createServerFn({ method: "POST" })
  .inputValidator((data) => adminAccessInput.parse(data))
  .handler(async ({ data }) => {
    await assertAdmin(data.accessToken);
    const [{ data: profiles, error: profilesError }, users, { data: roles, error: rolesError }] =
      await Promise.all([
        supabaseAdmin.from("profiles").select("id,login,full_name"),
        listAllAuthUsers(),
        supabaseAdmin.from("user_roles").select("user_id,role"),
      ]);
    if (profilesError) throw profilesError;
    if (rolesError) throw rolesError;
    const profileById = new Map<string, any>(
      (profiles ?? []).map((profile: any) => [profile.id, profile]),
    );
    const admins = new Set(
      (roles ?? []).filter((role) => role.role === "admin").map((role) => role.user_id),
    );
    return users
      .filter((user) => !admins.has(user.id))
      .map((user) => {
        const profile = profileById.get(user.id);
        return {
          id: user.id,
          login: profile?.login ?? "",
          banned_until: user.banned_until ?? null,
          full_name: profile?.full_name ?? null,
        };
      });
  });

export const listAdminStudentsOverview = createServerFn({ method: "POST" })
  .inputValidator((data) => adminAccessInput.parse(data))
  .handler(async ({ data }) => {
    await assertAdmin(data.accessToken);
    const [
      { data: profiles, error: profilesError },
      users,
      { data: roles, error: rolesError },
      { data: enrollments, error: enrollmentsError },
      { data: orders, error: ordersError },
      { data: lessons, error: lessonsError },
      { data: progress, error: progressError },
      { data: homework, error: homeworkError },
      { data: groups, error: groupsError },
      { data: memberships, error: membershipsError },
      { data: homeworkBlocks, error: homeworkBlocksError },
      { data: sqlAttempts, error: sqlAttemptsError },
      { data: quizAttempts, error: quizAttemptsError },
      { data: certificates, error: certificatesError },
      { data: quizSettings, error: quizSettingsError },
      { data: paymentRequests, error: paymentRequestsError },
    ] = await Promise.all([
      (supabaseAdmin as any)
        .from("profiles")
        .select(
          "id,login,full_name,avatar_url,created_at,course_start_at,archived_at,archived_by_group_id",
        ),
      listAllAuthUsers(),
      supabaseAdmin.from("user_roles").select("user_id,role"),
      (supabaseAdmin as any).from("course_enrollments").select("user_id,kind,status,order_id"),
      (supabaseAdmin as any)
        .from("course_orders")
        .select("id,user_id,status,total_kopecks,paid_at,admin_recorded,access_revoked_at")
        .eq("status", "paid")
        .order("created_at", { ascending: false }),
      supabaseAdmin.from("lessons").select("id,day_number,homework_md"),
      supabaseAdmin
        .from("lesson_progress")
        .select("user_id,lesson_id,completed,completed_at")
        .eq("completed", true),
      supabaseAdmin.from("homework_submissions").select("id,user_id,lesson_id,status,created_at"),
      supabaseAdmin
        .from("student_groups" as any)
        .select("id,name,description,created_at,updated_at,archived_at")
        .order("name"),
      supabaseAdmin.from("group_students" as any).select("group_id,student_id"),
      supabaseAdmin
        .from("lesson_blocks")
        .select("id,lesson_id,content")
        .eq("block_type", "homework"),
      supabaseAdmin
        .from("sql_sandbox_attempts")
        .select("user_id,block_id,task_id,passed,passed_at"),
      supabaseAdmin.from("quiz_attempts").select("user_id,lesson_id,passed,finished_at"),
      supabaseAdmin
        .from("certificates")
        .select(
          "id,user_id,certificate_number,verification_code,course_title,student_name,mentor_name,issued_at,revoked_at",
        )
        .order("issued_at", { ascending: false }),
      supabaseAdmin
        .from("final_quiz_settings" as any)
        .select("max_attempts")
        .eq("id", true)
        .maybeSingle(),
      (supabaseAdmin as any)
        .from("course_payment_requests")
        .select(
          "id,user_id,status,created_at,price_kopecks,discount_kopecks,total_kopecks,promo_code",
        )
        .eq("status", "awaiting_confirmation")
        .order("created_at", { ascending: false }),
    ]);
    for (const error of [
      profilesError,
      rolesError,
      enrollmentsError,
      ordersError,
      lessonsError,
      progressError,
      homeworkError,
      groupsError,
      membershipsError,
      homeworkBlocksError,
      sqlAttemptsError,
      quizAttemptsError,
      certificatesError,
      quizSettingsError,
      paymentRequestsError,
    ]) {
      if (error) throw error;
    }
    const admins = new Set(
      (roles ?? []).filter((role) => role.role === "admin").map((role) => role.user_id),
    );
    const profileById = new Map<string, any>(
      (profiles ?? []).map((profile: any) => [profile.id, profile]),
    );
    const enrollmentByUser = new Map(
      (enrollments ?? []).map((enrollment: any) => [enrollment.user_id, enrollment]),
    );
    const paidOrdersByUser = new Map<string, any[]>();
    for (const order of orders ?? []) {
      const current = paidOrdersByUser.get(order.user_id) ?? [];
      current.push(order);
      paidOrdersByUser.set(order.user_id, current);
    }
    const pendingPaymentByUser = new Map<string, any>();
    for (const request of paymentRequests ?? []) {
      if (!pendingPaymentByUser.has(request.user_id)) {
        pendingPaymentByUser.set(request.user_id, request);
      }
    }
    const completed = new Map<string, number>();
    (progress ?? []).forEach((item) =>
      completed.set(item.user_id, (completed.get(item.user_id) ?? 0) + 1),
    );
    const approved = new Map<string, number>();
    const pending = new Map<string, number>();
    (homework ?? []).forEach((item) => {
      const target =
        item.status === "approved" ? approved : item.status === "pending" ? pending : null;
      if (target) target.set(item.user_id, (target.get(item.user_id) ?? 0) + 1);
    });
    const progressByUser = new Map<string, typeof progress>();
    for (const item of progress ?? []) {
      const rows = progressByUser.get(item.user_id) ?? [];
      rows.push(item);
      progressByUser.set(item.user_id, rows);
    }
    const submissionsByUser = new Map<string, typeof homework>();
    for (const item of homework ?? []) {
      const rows = submissionsByUser.get(item.user_id) ?? [];
      rows.push(item);
      submissionsByUser.set(item.user_id, rows);
    }
    const sqlAttemptsByUser = new Map<string, typeof sqlAttempts>();
    for (const item of sqlAttempts ?? []) {
      const rows = sqlAttemptsByUser.get(item.user_id) ?? [];
      rows.push(item);
      sqlAttemptsByUser.set(item.user_id, rows);
    }
    const quizStatusByUser = new Map<
      string,
      { failed: number; passed: boolean; active: boolean }
    >();
    const finalLessonId = lessons?.find((lesson) => lesson.day_number === 14)?.id;
    for (const attempt of quizAttempts ?? []) {
      if (!finalLessonId || attempt.lesson_id !== finalLessonId) continue;
      const current = quizStatusByUser.get(attempt.user_id) ?? {
        failed: 0,
        passed: false,
        active: false,
      };
      if (!attempt.finished_at) current.active = true;
      else if (attempt.passed) current.passed = true;
      else current.failed += 1;
      quizStatusByUser.set(attempt.user_id, current);
    }
    const certificateByUser = new Map<
      string,
      typeof certificates extends (infer T)[] | null ? T : never
    >();
    for (const certificate of certificates ?? []) {
      const current = certificateByUser.get(certificate.user_id);
      if (!current || (current.revoked_at && !certificate.revoked_at)) {
        certificateByUser.set(certificate.user_id, certificate);
      }
    }
    const groupMembers = new Map<string, string[]>();
    (memberships ?? []).forEach((membership: any) => {
      const members = groupMembers.get(membership.group_id) ?? [];
      members.push(membership.student_id);
      groupMembers.set(membership.group_id, members);
    });
    const studentRows = users
      .filter((user) => !admins.has(user.id))
      .map((user) => {
        const profile = profileById.get(user.id);
        const enrollment = enrollmentByUser.get(user.id) as any;
        const paidOrdersForUser = paidOrdersByUser.get(user.id) ?? [];
        const activePaidOrder =
          paidOrdersForUser.find(
            (order) =>
              !order.access_revoked_at &&
              (order.id === enrollment?.order_id || order.admin_recorded),
          ) ?? null;
        const hasRevokedPaidOrder = paidOrdersForUser.length > 0 && !activePaidOrder;
        const fullAccess =
          Boolean(enrollment?.status !== "revoked" && activePaidOrder) ||
          (enrollment?.status !== "revoked" &&
            ((enrollment?.kind === "legacy" &&
              ["active", "completed"].includes(enrollment?.status)) ||
              (["individual", "group"].includes(enrollment?.kind) &&
                ["pending_start", "active", "completed"].includes(enrollment?.status))));
        const snapshots = buildHomeworkSnapshots({
          lessons: lessons ?? [],
          courseStartAt: profile?.course_start_at ?? null,
          progress: progressByUser.get(user.id) ?? [],
          submissions: submissionsByUser.get(user.id) ?? [],
          homeworkBlocks: homeworkBlocks ?? [],
          sqlAttempts: sqlAttemptsByUser.get(user.id) ?? [],
        });
        const homeworkCounts = countHomeworkTimings(snapshots);
        const currentDay = activePaidOrder ? 14 : courseDay(profile?.course_start_at ?? null);
        const quizStatus = quizStatusByUser.get(user.id);
        return {
          id: user.id,
          login: profile?.login ?? "",
          full_name: profile?.full_name ?? null,
          avatar_url: profile?.avatar_url ?? null,
          created_at: profile?.created_at ?? user.created_at,
          course_start_at: profile?.course_start_at ?? null,
          archived_at: profile?.archived_at ?? null,
          archived_by_group_id: profile?.archived_by_group_id ?? null,
          is_archived: Boolean(profile?.archived_at),
          is_paid: Boolean(activePaidOrder),
          has_full_access: fullAccess,
          access_blocked: enrollment?.status === "revoked" || hasRevokedPaidOrder,
          access_kind: (activePaidOrder
            ? "paid"
            : fullAccess
              ? "free_full"
              : enrollment?.kind === "trial"
                ? "trial"
                : "none") as "paid" | "free_full" | "trial" | "none",
          paid_amount_kopecks: activePaidOrder?.total_kopecks ?? null,
          paid_at: activePaidOrder?.paid_at ?? null,
          paymentRequest: pendingPaymentByUser.get(user.id) ?? null,
          enrollment,
          currentDay,
          currentAvailableLesson: currentDay ? Math.min(currentDay, 14) : 0,
          courseStatus: !profile?.course_start_at
            ? "not_scheduled"
            : currentDay === 0
              ? "upcoming"
              : quizStatus?.passed
                ? "completed"
                : "in_progress",
          homeworkCounts,
          canGrantQuizAttempt: Boolean(
            quizStatus &&
            quizStatus.failed >= ((quizSettings as any)?.max_attempts ?? 3) &&
            !quizStatus.passed &&
            !quizStatus.active,
          ),
          certificate: certificateByUser.get(user.id) ?? null,
          banned_until: user.banned_until ?? null,
          completed: completed.get(user.id) ?? 0,
          approved: approved.get(user.id) ?? 0,
          pending: pending.get(user.id) ?? 0,
        };
      });
    return {
      students: studentRows,
      totalLessons: lessons?.length || 14,
      quizEligibility: Object.fromEntries(
        studentRows.map((student) => [student.id, student.canGrantQuizAttempt]),
      ),
      groups: (groups ?? []).map((group: any) => ({
        ...group,
        studentIds: groupMembers.get(group.id) ?? [],
      })),
    };
  });

const studentIdsInput = adminAccessInput.extend({
  studentIds: z.array(z.string().uuid()).min(1).max(1000),
});
const fullPaymentInput = studentIdInput.extend({ paid: z.boolean() });
const rejectPaymentRequestInput = adminAccessInput.extend({
  requestId: z.string().uuid(),
  userId: z.string().uuid(),
});

export const archiveAdminStudents = createServerFn({ method: "POST" })
  .inputValidator((data) => studentIdsInput.parse(data))
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const { data: count, error } = await (supabaseAdmin as any).rpc("admin_archive_students", {
      p_actor_id: actorId,
      p_student_ids: data.studentIds,
    });
    if (error) throw error;
    return { count: Number(count ?? 0) };
  });

export const restoreAdminStudents = createServerFn({ method: "POST" })
  .inputValidator((data) => studentIdsInput.parse(data))
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const { data: count, error } = await (supabaseAdmin as any).rpc("admin_restore_students", {
      p_actor_id: actorId,
      p_student_ids: data.studentIds,
    });
    if (error) throw error;
    return { count: Number(count ?? 0) };
  });

export const setAdminStudentFullPayment = createServerFn({ method: "POST" })
  .inputValidator((data) => fullPaymentInput.parse(data))
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const { data: result, error } = await (supabaseAdmin as any).rpc(
      "admin_set_student_full_payment",
      { p_actor_id: actorId, p_student_id: data.userId, p_paid: data.paid },
    );
    if (error) throw error;
    if (data.paid) {
      const { error: requestError } = await (supabaseAdmin as any)
        .from("course_payment_requests")
        .update({
          status: "confirmed",
          reviewed_at: new Date().toISOString(),
          reviewed_by: actorId,
        })
        .eq("user_id", data.userId)
        .eq("status", "awaiting_confirmation");
      if (requestError) throw requestError;
      try {
        await notifyStudentPaymentConfirmed({
          orderId: String(result.order_id ?? data.userId),
          userId: data.userId,
        });
      } catch (notificationError) {
        console.error("Не удалось уведомить студента о подтверждении оплаты", notificationError);
      }
    }
    return result;
  });

export const rejectAdminStudentPaymentRequest = createServerFn({ method: "POST" })
  .inputValidator((data) => rejectPaymentRequestInput.parse(data))
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const db = supabaseAdmin as never as { from: (name: string) => any };
    const { data: request, error } = await db
      .from("course_payment_requests")
      .update({
        status: "rejected",
        reviewed_at: new Date().toISOString(),
        reviewed_by: actorId,
      })
      .eq("id", data.requestId)
      .eq("user_id", data.userId)
      .eq("status", "awaiting_confirmation")
      .select("id,user_id")
      .maybeSingle();
    if (error) throw error;
    if (!request) throw new Error("Заявка уже обработана или не найдена");
    await notifyStudentPaymentRejected({ requestId: request.id, userId: request.user_id });
    return { rejected: true };
  });

export const createAdminStudent = createServerFn({ method: "POST" })
  .inputValidator((data) => validateStudentInput(createStudentInput, data))
  .handler(async ({ data }) => {
    await assertAdmin(data.accessToken);
    const login = data.login.toLowerCase();
    await assertAvailableLogin(login);
    const fullName = [data.firstName.trim(), data.lastName.trim()].filter(Boolean).join(" ");
    const courseStartAt = data.courseStartDate ? courseStartFromDate(data.courseStartDate) : null;
    const technicalEmail = `${login}.${randomHex(8)}@students.startqa.local`;
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: technicalEmail,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: fullName, login },
    });
    if (error || !created.user) throw error ?? new Error("Не удалось создать ученика");
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .update({
        full_name: fullName,
        login,
        course_start_at: courseStartAt,
      })
      .eq("id", created.user.id);
    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id, false);
      throw profileError;
    }
    return { id: created.user.id, fullName, login, password: data.password };
  });

export const updateAdminStudent = createServerFn({ method: "POST" })
  .inputValidator((data) => validateStudentInput(updateStudentInput, data))
  .handler(async ({ data }) => {
    await assertAdmin(data.accessToken);
    const login = data.login.toLowerCase();
    await assertAvailableLogin(login, data.userId);
    const fullName = [data.firstName.trim(), data.lastName.trim()].filter(Boolean).join(" ");
    const { data: existing, error: existingError } = await supabaseAdmin
      .from("profiles")
      .select("course_start_at")
      .eq("id", data.userId)
      .single();
    if (existingError) throw existingError;
    const selectedDate = data.courseStartDate || null;
    const courseStartChanged =
      data.courseStartDate !== undefined &&
      selectedDate !== (existing.course_start_at ? courseDate(existing.course_start_at) : null);
    if (
      courseStartChanged &&
      existing.course_start_at &&
      Date.parse(existing.course_start_at) <= Date.now()
    ) {
      throw new Error(
        "Обучение уже началось. Изменить дату старта обычным редактированием нельзя.",
      );
    }
    if (data.password) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
        password: data.password,
      });
      if (error) throw error;
    }
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .update({
        full_name: fullName,
        login,
        ...(courseStartChanged
          ? { course_start_at: selectedDate ? courseStartFromDate(selectedDate) : null }
          : {}),
      })
      .eq("id", data.userId);
    if (profileError) throw profileError;
    return { ok: true };
  });

export const resetAdminStudentPassword = createServerFn({ method: "POST" })
  .inputValidator((data) => studentIdInput.parse(data))
  .handler(async ({ data }) => {
    await assertAdmin(data.accessToken);
    const password = generateStudentPassword();
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password });
    if (error) throw error;
    return { password };
  });

export const setAdminStudentBlocked = createServerFn({ method: "POST" })
  .inputValidator((data) => blockStudentInput.parse(data))
  .handler(async ({ data }) => {
    const adminId = await assertAdmin(data.accessToken);
    if (adminId === data.userId && data.blocked)
      throw new Error("Нельзя заблокировать самого себя");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.blocked ? "876600h" : "none",
    });
    if (error) throw error;
    return { ok: true };
  });

export const deleteAdminStudent = createServerFn({ method: "POST" })
  .inputValidator((data) => studentIdInput.parse(data))
  .handler(async ({ data }) => {
    const adminId = await assertAdmin(data.accessToken);
    if (adminId === data.userId) throw new Error("Нельзя удалить самого себя");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId, false);
    if (error) throw error;
    return { ok: true };
  });
