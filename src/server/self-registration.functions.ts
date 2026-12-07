import { createClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const input = z.object({
  firstName: z.string().trim().min(2, "Укажи имя (не короче 2 символов).").max(60),
  lastName: z.string().trim().max(60).optional().default(""),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Укажи корректный email для восстановления пароля.")
    .max(254),
  contactType: z.enum(["telegram", "vk", "max"]),
  contact: z.string().trim().min(2).max(200),
  consent: z.literal(true),
});

function randomHex(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function generatePassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function validContact(type: "telegram" | "vk" | "max", value: string) {
  if ([...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))
    return false;
  if (type === "telegram") {
    const username = value
      .normalize("NFKC")
      .trim()
      .replace(/^https?:\/\/(www\.)?t\.me\//i, "")
      .replace(/^@/, "");
    return /^[a-zA-Z0-9_]{5,32}$/.test(username);
  }
  if (type === "vk") {
    const username = value
      .normalize("NFKC")
      .trim()
      .replace(/^(?:https?:\/\/)?(?:www\.)?(?:m\.)?vk\.com\//i, "")
      .replace(/^@/, "")
      .replace(/\/$/, "");
    return /^(?:id)?[0-9]{1,20}$/.test(username) || /^[a-zA-Z0-9_.]{3,32}$/.test(username);
  }
  return value.trim().length >= 5;
}

export const registerStudent = createServerFn({ method: "POST" })
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }) => {
    if (!validContact(data.contactType, data.contact)) {
      throw new Error(
        data.contactType === "telegram"
          ? "Укажи username Telegram или ссылку t.me."
          : data.contactType === "vk"
            ? "Укажи имя пользователя или ссылку на профиль ВКонтакте."
            : "Укажи номер телефона или ссылку на профиль MAX.",
      );
    }

    const { data: settings, error: settingsError } = await supabaseAdmin
      .from("commerce_settings" as never)
      .select("registration_enabled,trial_enabled")
      .eq("id", true)
      .maybeSingle();
    if (settingsError) throw new Error("Не удалось проверить доступность регистрации.");
    const offer = settings as unknown as {
      registration_enabled: boolean;
      trial_enabled: boolean;
    } | null;
    if (!offer?.registration_enabled || !offer.trial_enabled) {
      throw new Error("Самостоятельная регистрация временно закрыта.");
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

    const password = generatePassword();
    const email = data.email.trim().toLowerCase();
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        login,
        registration_type: "self_service",
        contact_type: data.contactType,
        contact: data.contact,
        consent_at: new Date().toISOString(),
        consent_version: "2026-12-07",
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
        contact_type: data.contactType,
        contact: data.contact,
        stage: "registered",
        consent_at: new Date().toISOString(),
        source: { type: "self_service", privacy_version: "2026-12-07" },
      } as never);
    if (acquisitionError) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id, false);
      console.error("Self-service acquisition profile creation failed", acquisitionError);
      throw new Error(
        "Не получилось сохранить контакт для связи. Проверь данные и попробуй снова.",
      );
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
      password,
    });
    if (signInError || !signedIn.session) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id, false);
      console.error("New self-service account could not establish a session", signInError);
      throw new Error("Аккаунт создан, но не удалось сразу войти. Обратись к наставнику.");
    }

    return {
      login,
      password,
      session: {
        access_token: signedIn.session.access_token,
        refresh_token: signedIn.session.refresh_token,
      },
    };
  });
