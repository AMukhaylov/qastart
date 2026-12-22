/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  blockCompletionCondition,
  isBlockRequired,
  type LessonBlock,
} from "@/lib/interactive-lesson";
import { buildLessonQuestionAnswer } from "@/lib/lesson-question-answer";
import {
  notifyAdminsStudentRegistered,
  sendStudentRegistrationCredentials,
} from "./notifications.server";

const input = z.object({
  firstName: z.string().trim().min(2, "Укажи имя (не короче 2 символов).").max(60),
  lastName: z.string().trim().max(60).optional().default(""),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Укажи корректный email для восстановления пароля.")
    .max(254),
  password: z
    .string()
    .min(8, "Пароль должен быть не короче 8 символов.")
    .refine((value) => new TextEncoder().encode(value).length <= 72, {
      message: "Пароль должен занимать не больше 72 байт.",
    }),
  consent: z.literal(true),
  promoCode: z.string().trim().max(40).optional(),
  freeLessonVisitorId: z.string().uuid().optional(),
});

function randomHex(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function saveCompletedFreeLesson(userId: string, visitorId: string) {
  const { data: lesson, error: lessonError } = await supabaseAdmin
    .from("lessons")
    .select("id")
    .eq("day_number", 1)
    .maybeSingle();
  if (lessonError) throw lessonError;
  if (!lesson) throw new Error("Не удалось найти первый урок.");

  const [{ data: blocks, error: blocksError }, { data: events, error: eventsError }] =
    await Promise.all([
      supabaseAdmin
        .from("lesson_blocks")
        .select("id,lesson_id,block_type,content")
        .eq("lesson_id", lesson.id)
        .order("position"),
      supabaseAdmin
        .from("free_lesson_events")
        .select("event_type,event_key,detail,created_at")
        .eq("visitor_id", visitorId)
        .in("event_type", ["lesson_completed", "answer"])
        .order("created_at", { ascending: false }),
    ]);
  if (blocksError) throw blocksError;
  if (eventsError) throw eventsError;
  if (!(events ?? []).some((event) => event.event_type === "lesson_completed")) {
    throw new Error("Сначала заверши бесплатный урок, чтобы сохранить его прогресс.");
  }

  const visibleRequiredBlocks = (blocks ?? []).filter((block) => {
    const content = block.content as Record<string, unknown>;
    return (
      content.visible !== false &&
      isBlockRequired({
        block_type: block.block_type as LessonBlock["block_type"],
        content,
      })
    );
  });
  const answerEvents = events ?? [];
  const answers: Array<{
    user_id: string;
    lesson_id: string;
    block_id: string;
    question_text: string;
    options: string[];
    selected_indexes: number[];
    correct_indexes: number[];
    is_correct: boolean;
  }> = [];

  for (const block of visibleRequiredBlocks) {
    const safeBlock = {
      id: block.id,
      block_type: block.block_type as LessonBlock["block_type"],
      content: block.content as Record<string, unknown>,
    };
    if (blockCompletionCondition(safeBlock) !== "question_answered") continue;
    const event = answerEvents.find(
      (row) => row.event_type === "answer" && row.event_key === block.id && row.detail,
    );
    if (!event?.detail) throw new Error("Не удалось проверить ответы бесплатного урока.");
    const selectedIndexes = event.detail.split(",").map(Number);
    const answer = buildLessonQuestionAnswer(block.content, selectedIndexes);
    answers.push({
      user_id: userId,
      lesson_id: lesson.id,
      block_id: block.id,
      question_text: answer.questionText,
      options: answer.options,
      selected_indexes: answer.selectedIndexes,
      correct_indexes: answer.correctIndexes,
      is_correct: answer.isCorrect,
    });
  }

  if (answers.length > 0) {
    const { error } = await supabaseAdmin.from("lesson_question_answers").insert(answers);
    if (error) throw error;
  }
  const { error: blockProgressError } = await supabaseAdmin.from("lesson_block_progress").upsert(
    visibleRequiredBlocks.map((block) => ({
      user_id: userId,
      lesson_id: lesson.id,
      block_id: block.id,
    })),
    { onConflict: "user_id,block_id" },
  );
  if (blockProgressError) throw blockProgressError;
  const { error: lessonProgressError } = await supabaseAdmin.from("lesson_progress").upsert(
    {
      user_id: userId,
      lesson_id: lesson.id,
      completed: true,
      completed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,lesson_id" },
  );
  if (lessonProgressError) throw lessonProgressError;
}

export const registerStudent = createServerFn({ method: "POST" })
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }) => {
    const { data: settings, error: settingsError } = await supabaseAdmin
      .from("commerce_settings" as never)
      .select("registration_enabled")
      .eq("id", true)
      .maybeSingle();
    if (settingsError) throw new Error("Не удалось проверить регистрацию.");
    const offer = settings as unknown as {
      registration_enabled: boolean;
    } | null;
    if (!offer?.registration_enabled) {
      throw new Error("Самостоятельная регистрация временно закрыта.");
    }

    const promoCode = data.promoCode?.trim().toUpperCase() || null;
    if (promoCode) {
      // Recheck the campaign on the server. Client-side quotes are presentation only.
      const db = supabaseAdmin as never as {
        from: (name: string) => any;
        rpc: (name: string, args: Record<string, unknown>) => any;
      };
      const { data: promo, error } = await db
        .from("promotion_codes")
        .select("code,enabled,starts_at,expires_at,max_uses")
        .eq("code", promoCode)
        .maybeSingle();
      if (error) throw new Error("Не удалось проверить промокод. Попробуй ещё раз.");
      if (
        !promo?.enabled ||
        Date.parse(promo.starts_at) > Date.now() ||
        (promo.expires_at && Date.parse(promo.expires_at) <= Date.now())
      ) {
        throw new Error("Промокод недействителен или срок акции закончился.");
      }
      if (promo.max_uses != null) {
        const { count, error: usageError } = await db
          .from("promotion_code_applications")
          .select("user_id", { count: "exact", head: true })
          .eq("promo_code", promo.code);
        if (usageError) throw new Error("Не удалось проверить промокод. Попробуй ещё раз.");
        if ((count ?? 0) >= promo.max_uses) throw new Error("Лимит применений промокода исчерпан.");
      }
    }

    if (data.freeLessonVisitorId) {
      const { data: completion, error: completionError } = await supabaseAdmin
        .from("free_lesson_events")
        .select("visitor_id")
        .eq("visitor_id", data.freeLessonVisitorId)
        .eq("event_type", "lesson_completed")
        .limit(1)
        .maybeSingle();
      if (completionError) throw new Error("Не удалось проверить завершение бесплатного урока.");
      if (!completion) throw new Error("Сначала заверши бесплатный урок.");
    }

    // This RPC stores only a hash of the proxy-verified client IP and caps
    // account creation at 10 attempts per ten-minute window.
    const trustedIp = getRequestHeader("x-real-ip")?.trim();
    if (trustedIp) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(trustedIp));
      const ipHash = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const { data: allowed, error } = await supabaseAdmin.rpc(
        "reserve_course_application_attempt",
        {
          p_ip_hash: ipHash,
        },
      );
      if (error) throw new Error("Регистрация временно недоступна. Попробуй позже.");
      if (!allowed)
        throw new Error("Слишком много попыток. Попробуй зарегистрироваться через 10 минут.");
    }

    const fullName = [data.firstName, data.lastName].filter(Boolean).join(" ");
    let login = "";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      login = `qa_${randomHex(5)}`;
      const { data: existing, error } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .ilike("login", login)
        .maybeSingle();
      if (error) throw new Error("Не удалось создать логин. Попробуй ещё раз.");
      if (!existing) break;
      login = "";
    }
    if (!login) throw new Error("Не удалось создать уникальный логин. Попробуй ещё раз.");

    const email = data.email.trim().toLowerCase();
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        login,
        registration_type: "self_service",
        contact_type: "email",
        contact: email,
        consent_at: new Date().toISOString(),
        consent_version: "2026-12-11",
      },
    });
    if (createError || !created.user) {
      console.error("Self-service student creation failed", createError);
      if (
        createError?.message.toLowerCase().includes("already") ||
        createError?.code === "email_exists"
      ) {
        throw new Error("Этот email уже используется. Войди или восстанови пароль по почте.");
      }
      throw new Error("Не получилось создать аккаунт. Попробуй ещё раз позже.");
    }

    const { error: acquisitionError } = await supabaseAdmin
      .from("acquisition_profiles" as never)
      .insert({
        user_id: created.user.id,
        contact_type: "email",
        contact: email,
        stage: "registered",
        consent_at: new Date().toISOString(),
        source: { type: "self_service", privacy_version: "2026-12-11", promo_code: promoCode },
      } as never);
    if (acquisitionError) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id, false);
      console.error("Self-service acquisition profile creation failed", acquisitionError);
      throw new Error(
        "Не получилось сохранить контакт для связи. Проверь данные и попробуй снова.",
      );
    }

    if (promoCode) {
      const db = supabaseAdmin as never as {
        from: (name: string) => any;
        rpc: (name: string, args: Record<string, unknown>) => any;
      };
      const { error: applicationError } = await db.rpc("apply_promotion_code", {
        p_user_id: created.user.id,
        p_code: promoCode,
      });
      if (applicationError) {
        await supabaseAdmin.auth.admin.deleteUser(created.user.id, false);
        console.error("Self-service promotion application failed", applicationError);
        throw new Error("Не получилось применить промокод к аккаунту. Попробуй ещё раз.");
      }
    }

    if (data.freeLessonVisitorId) {
      try {
        await saveCompletedFreeLesson(created.user.id, data.freeLessonVisitorId);
      } catch (error) {
        await supabaseAdmin.auth.admin.deleteUser(created.user.id, false);
        console.error(
          "Free lesson completion could not be saved to the new student account",
          error,
        );
        throw error instanceof Error
          ? error
          : new Error("Не получилось сохранить завершение первого урока. Попробуй ещё раз.");
      }
    }

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id, false);
      throw new Error("Сервис авторизации временно недоступен.");
    }
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signedIn, error: signInError } = await client.auth.signInWithPassword({
      email,
      password: data.password,
    });
    if (signInError || !signedIn.session) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id, false);
      console.error("New self-service account could not establish a session", signInError);
      throw new Error("Аккаунт создан, но не удалось сразу войти. Обратись к наставнику.");
    }

    try {
      await notifyAdminsStudentRegistered({
        userId: created.user.id,
        studentName: fullName,
        login,
      });
    } catch (error) {
      console.error("Не удалось уведомить администраторов о новой регистрации", error);
    }

    const credentialsEmailSent = await sendStudentRegistrationCredentials({
      userId: created.user.id,
      email,
      login,
      password: data.password,
    });

    return {
      login,
      credentialsEmailSent,
      session: {
        access_token: signedIn.session.access_token,
        refresh_token: signedIn.session.refresh_token,
      },
    };
  });
