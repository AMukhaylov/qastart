/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { notifyAdminsStudentRegistered } from "./notifications.server";

const input = z
  .object({
    firstName: z.string().trim().min(2, "Укажи имя (не короче 2 символов).").max(60),
    lastName: z.string().trim().min(2, "Укажи фамилию (не короче 2 символов).").max(60),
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
    passwordConfirmation: z.string().min(1, "Повтори пароль."),
    consent: z.literal(true),
    promoCode: z.string().trim().max(40).optional(),
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    message: "Пароли не совпадают.",
    path: ["passwordConfirmation"],
  });

function randomHex(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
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

    return {
      login,
      session: {
        access_token: signedIn.session.access_token,
        refresh_token: signedIn.session.refresh_token,
      },
    };
  });
