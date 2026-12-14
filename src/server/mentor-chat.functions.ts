import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { Resend } from "resend";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getRolesForAccessToken, getUserIdForAccessToken } from "./admin-auth.server";
import { renderAdminEmail } from "@/lib/admin-email";
import { notifyAdminsMentorChatMessage } from "./notifications.server";

const accessTokenSchema = z.string().min(20).max(4096);
const guestTokenSchema = z.string().min(40).max(100);
const conversationIdSchema = z.string().uuid();
const requestIdSchema = z.string().uuid();
const CHAT_ATTACHMENTS_BUCKET = "mentor-chat-attachments";
const MAX_CHAT_ATTACHMENT_SIZE = 12 * 1024 * 1024;
const MAX_CHAT_ATTACHMENTS = 5;
const chatAttachmentTypeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/rtf",
  "application/json",
  "application/xml",
  "text/xml",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);
const chatAttachmentSchema = z.object({
  path: z.string().min(1).max(500),
  name: z.string().min(1).max(180),
  type: chatAttachmentTypeSchema,
  size: z.number().int().positive().max(MAX_CHAT_ATTACHMENT_SIZE),
});
const chatAttachmentsSchema = z.array(chatAttachmentSchema).max(MAX_CHAT_ATTACHMENTS).default([]);
const stripControlCharacters = (value: string) =>
  [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 || code === 9 || code === 10 || code === 13;
    })
    .join("");
const cleanName = (value: string) =>
  stripControlCharacters(value).replace(/[<>]/g, " ").trim().slice(0, 100);
const cleanBody = (value: string) => stripControlCharacters(value).trim();
async function runChatSideEffect(label: string, operation: () => Promise<unknown>) {
  try {
    await operation();
  } catch (error) {
    console.error(label, error);
  }
}
const messagePreview = (body: string, attachments: { name: string }[]) =>
  body.slice(0, 1000) ||
  (attachments.length
    ? `📎 ${attachments
        .map((file) => file.name)
        .join(", ")
        .slice(0, 900)}`
    : "Вложение");

async function hashGuestToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function getActor(input: { accessToken?: string; guestToken?: string }) {
  if (input.accessToken) {
    const userId = await getUserIdForAccessToken(input.accessToken);
    const roles = await getRolesForAccessToken(input.accessToken);
    return { kind: roles.includes("admin") ? ("admin" as const) : ("student" as const), userId };
  }
  if (!input.guestToken) throw new Error("Сессия чата не найдена. Обнови страницу.");
  return { kind: "guest" as const, guestTokenHash: await hashGuestToken(input.guestToken) };
}

async function getOrCreateConversation(input: {
  actor: Awaited<ReturnType<typeof getActor>>;
  guestToken?: string;
  name?: string;
  email?: string;
}) {
  if (input.actor.kind === "admin")
    throw new Error("Администратору доступен раздел чата в панели управления.");
  if (input.actor.kind === "student") {
    const { data: studentConversation, error } = await supabaseAdmin
      .from("mentor_conversations")
      .select("id")
      .eq("student_id", input.actor.userId)
      .maybeSingle();
    if (error) throw error;

    if (input.guestToken) {
      const guestTokenHash = await hashGuestToken(input.guestToken);
      const { data: guestConversation, error: guestError } = await supabaseAdmin
        .from("mentor_conversations")
        .select("id")
        .eq("guest_token_hash", guestTokenHash)
        .is("student_id", null)
        .maybeSingle();
      if (guestError) throw guestError;
      if (guestConversation && guestConversation.id !== studentConversation?.id) {
        if (studentConversation) {
          const { error: moveError } = await supabaseAdmin
            .from("mentor_messages")
            .update({ conversation_id: studentConversation.id })
            .eq("conversation_id", guestConversation.id);
          if (moveError) throw moveError;
          const { error: deleteError } = await supabaseAdmin
            .from("mentor_conversations")
            .delete()
            .eq("id", guestConversation.id);
          if (deleteError) throw deleteError;
        } else {
          const { error: claimError } = await supabaseAdmin
            .from("mentor_conversations")
            .update({ student_id: input.actor.userId, guest_token_hash: null })
            .eq("id", guestConversation.id);
          if (claimError) throw claimError;
          return guestConversation.id;
        }
      }
    }
    if (studentConversation) return studentConversation.id;
    const { data, error: createError } = await supabaseAdmin
      .from("mentor_conversations")
      .insert({ student_id: input.actor.userId })
      .select("id")
      .single();
    if (createError?.code === "23505") {
      const { data: raced, error: raceError } = await supabaseAdmin
        .from("mentor_conversations")
        .select("id")
        .eq("student_id", input.actor.userId)
        .single();
      if (raceError) throw raceError;
      return raced.id;
    }
    if (createError) throw createError;
    return data.id;
  }

  if (input.actor.kind !== "guest") throw new Error("Недостаточно прав.");

  const { data: existing, error } = await supabaseAdmin
    .from("mentor_conversations")
    .select("id")
    .eq("guest_token_hash", input.actor.guestTokenHash)
    .is("student_id", null)
    .maybeSingle();
  if (error) throw error;
  if (existing) {
    if (input.name || input.email) {
      const { error: updateError } = await supabaseAdmin
        .from("mentor_conversations")
        .update({ guest_name: input.name ?? null, guest_email: input.email ?? null })
        .eq("id", existing.id);
      if (updateError) throw updateError;
    }
    return existing.id;
  }
  const { data, error: createError } = await supabaseAdmin
    .from("mentor_conversations")
    .insert({
      student_id: null,
      guest_token_hash: input.actor.guestTokenHash,
      guest_name: input.name ?? null,
      guest_email: input.email ?? null,
    })
    .select("id")
    .single();
  if (createError) throw createError;
  return data.id;
}

async function readMessages(conversationId: string) {
  const { data, error } = await supabaseAdmin
    .from("mentor_messages")
    .select(
      "id,conversation_id,sender_id,sender_role,sender_name,body,attachments,created_at,read_at,client_request_id",
    )
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(250);
  if (error) throw error;
  const rows = data ?? [];
  const attachmentPaths = rows.flatMap((message) =>
    Array.isArray(message.attachments)
      ? message.attachments.flatMap((attachment) => {
          if (!attachment || typeof attachment !== "object") return [];
          const path = (attachment as { path?: unknown }).path;
          return typeof path === "string" && path.startsWith(`${conversationId}/`) ? [path] : [];
        })
      : [],
  );
  const signedByPath = new Map<string, string>();
  if (attachmentPaths.length) {
    const { data: signed, error: signedError } = await supabaseAdmin.storage
      .from(CHAT_ATTACHMENTS_BUCKET)
      .createSignedUrls([...new Set(attachmentPaths)], 60 * 60);
    if (signedError) console.error("Не удалось подписать вложения чата", signedError);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) signedByPath.set(item.path, item.signedUrl);
    }
  }
  return rows.map((message) => ({
    ...message,
    attachments: Array.isArray(message.attachments)
      ? message.attachments.map((attachment) => {
          if (!attachment || typeof attachment !== "object") return attachment;
          const file = attachment as { path?: string };
          return { ...file, url: file.path ? (signedByPath.get(file.path) ?? null) : null };
        })
      : [],
  }));
}

const uploadUrlInputSchema = z.object({
  accessToken: accessTokenSchema.optional(),
  guestToken: guestTokenSchema.optional(),
  name: z.string().trim().min(1).max(100).optional(),
  email: z.string().email().max(254).optional().or(z.literal("")),
  files: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(180),
        type: chatAttachmentTypeSchema,
        size: z.number().int().positive().max(MAX_CHAT_ATTACHMENT_SIZE),
      }),
    )
    .min(1)
    .max(MAX_CHAT_ATTACHMENTS),
});

export const createMentorChatUploadUrls = createServerFn({ method: "POST" })
  .inputValidator((input) => uploadUrlInputSchema.parse(input))
  .handler(async ({ data }) => {
    if (data.files.reduce((sum, file) => sum + file.size, 0) > 24 * 1024 * 1024)
      throw new Error("Общий размер вложений не должен превышать 24 МБ.");
    const actor = await getActor(data);
    if (actor.kind === "admin") throw new Error("Для вложений используй админ-панель чата.");
    if (actor.kind === "guest" && !data.name?.trim())
      throw new Error("Укажи имя, чтобы отправить сообщение.");
    const conversationId = await getOrCreateConversation({
      actor,
      guestToken: data.guestToken,
      name: data.name ? cleanName(data.name) : undefined,
      email: data.email?.trim().toLowerCase() || undefined,
    });
    const uploads = await Promise.all(
      data.files.map(async (file) => {
        const safeName = file.name
          .replace(/[\\/:*?"<>|]/g, "_")
          .replace(/\p{Cc}/gu, "_")
          .replace(/\.\.+/g, ".")
          .slice(0, 140);
        const path = `${conversationId}/${crypto.randomUUID()}-${safeName}`;
        const { data: signed, error } = await supabaseAdmin.storage
          .from(CHAT_ATTACHMENTS_BUCKET)
          .createSignedUploadUrl(path, { upsert: false });
        if (error) throw error;
        return {
          path: signed.path,
          token: signed.token,
          name: file.name,
          type: file.type,
          size: file.size,
        };
      }),
    );
    return { conversationId, uploads };
  });

export const loadMentorConversation = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: accessTokenSchema.optional(),
        guestToken: guestTokenSchema.optional(),
        name: z.string().max(100).optional(),
        email: z.string().email().max(254).optional().or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    scheduleOutboxProcessing();
    const actor = await getActor(data);
    if (actor.kind === "admin")
      throw new Error("Администратору доступен раздел чата в панели управления.");
    if (actor.kind === "guest") {
      const { data: guestConversation, error } = await supabaseAdmin
        .from("mentor_conversations")
        .select("id")
        .eq("guest_token_hash", actor.guestTokenHash)
        .is("student_id", null)
        .maybeSingle();
      if (error) throw error;
      if (!guestConversation) return { conversationId: null, messages: [] };
      if (data.name || data.email) {
        const { error: updateError } = await supabaseAdmin
          .from("mentor_conversations")
          .update({
            guest_name: data.name ? cleanName(data.name) : null,
            guest_email: data.email?.trim().toLowerCase() || null,
          })
          .eq("id", guestConversation.id);
        if (updateError) throw updateError;
      }
      return {
        conversationId: guestConversation.id,
        messages: await readMessages(guestConversation.id),
      };
    }
    const conversationId = await getOrCreateConversation({
      actor,
      guestToken: data.guestToken,
      name: data.name ? cleanName(data.name) : undefined,
      email: data.email?.trim().toLowerCase() || undefined,
    });
    return { conversationId, messages: await readMessages(conversationId) };
  });

const sendSchema = z
  .object({
    accessToken: accessTokenSchema.optional(),
    guestToken: guestTokenSchema.optional(),
    body: z.string().max(4000).default(""),
    requestId: requestIdSchema,
    name: z.string().trim().min(1).max(100).optional(),
    email: z.string().email().max(254).optional().or(z.literal("")),
    attachments: chatAttachmentsSchema,
  })
  .refine(
    (input) => input.body.trim().length > 0 || input.attachments.length > 0,
    "Напиши сообщение или добавь файл.",
  );

async function queueEmail(input: {
  conversationId: string;
  kind: "admin" | "guest" | "student";
  email: string;
  senderName: string;
  preview: string;
}) {
  const groupKey = `mentor-chat:${input.conversationId}:${input.kind}`;
  const { data: pending, error } = await supabaseAdmin
    .from("chat_email_outbox")
    .select("id,message_count")
    .eq("group_key", groupKey)
    .eq("status", "pending")
    .maybeSingle();
  if (error) throw error;
  const now = new Date(Date.now() + 30_000).toISOString();
  if (pending) {
    const { error: updateError } = await supabaseAdmin
      .from("chat_email_outbox")
      .update({
        recipient_email: input.email,
        sender_name: input.senderName,
        message_preview: input.preview,
        message_count: pending.message_count + 1,
        available_at: now,
        updated_at: new Date().toISOString(),
      })
      .eq("id", pending.id);
    if (updateError) throw updateError;
    return;
  }
  const { error: insertError } = await supabaseAdmin.from("chat_email_outbox").insert({
    group_key: groupKey,
    conversation_id: input.conversationId,
    recipient_kind: input.kind,
    recipient_email: input.email,
    sender_name: input.senderName,
    message_preview: input.preview,
    available_at: now,
  });
  if (insertError?.code === "23505") return;
  if (insertError) throw insertError;
}

let outboxProcessing = false;
async function processChatEmailOutbox() {
  if (outboxProcessing) return;
  outboxProcessing = true;
  try {
    await supabaseAdmin
      .from("chat_email_outbox")
      .update({
        status: "pending",
        available_at: new Date().toISOString(),
        last_error: "Повтор после прерванной отправки",
      })
      .eq("status", "sending")
      .lt("updated_at", new Date(Date.now() - 10 * 60_000).toISOString());
    const { data: due, error } = await supabaseAdmin
      .from("chat_email_outbox")
      .select("*")
      .eq("status", "pending")
      .lte("available_at", new Date().toISOString())
      .order("available_at")
      .limit(20);
    if (error) throw error;
    for (const item of due ?? []) {
      const { data: claimed, error: claimError } = await supabaseAdmin
        .from("chat_email_outbox")
        .update({
          status: "sending",
          attempts: item.attempts + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      if (claimError || !claimed) continue;
      try {
        if (item.recipient_kind !== "admin") {
          const { data: unread, error: unreadError } = await supabaseAdmin
            .from("mentor_messages")
            .select("id")
            .eq("conversation_id", item.conversation_id)
            .eq("sender_role", "mentor")
            .is("read_at", null)
            .limit(1);
          if (unreadError) throw unreadError;
          if (!unread?.length) {
            await supabaseAdmin
              .from("chat_email_outbox")
              .update({ status: "sent" })
              .eq("id", item.id);
            continue;
          }
        }
        const apiKey = process.env.RESEND_API_KEY;
        const from = process.env.ADMIN_NOTIFICATION_FROM;
        if (!apiKey || !from) throw new Error("Email-сервис не настроен");
        const email = renderAdminEmail({
          preheader: item.message_preview.slice(0, 120),
          title:
            item.recipient_kind === "admin"
              ? "Новое сообщение в чате QA Start"
              : "Наставник ответил в QA Start",
          description:
            item.recipient_kind === "admin"
              ? "В чате появилось новое сообщение."
              : "В чате есть непрочитанный ответ наставника.",
          fields: [
            {
              label: item.recipient_kind === "admin" ? "Отправитель" : "Сообщение",
              value: item.sender_name,
            },
            { label: "Текст", value: item.message_preview },
            { label: "Сообщений", value: String(item.message_count) },
          ],
          actionLabel: "Открыть чат",
          actionUrl:
            item.recipient_kind === "admin"
              ? `https://startqa.ru/admin/chat?conversation=${item.conversation_id}`
              : item.recipient_kind === "guest"
                ? "https://startqa.ru/?chat=open"
                : "https://startqa.ru/dashboard?chat=open",
        });
        const { error: sendError } = await new Resend(apiKey).emails.send(
          {
            from,
            to: [
              item.recipient_kind === "admin" ? "qastart.school@yandex.ru" : item.recipient_email,
            ],
            subject:
              item.recipient_kind === "admin"
                ? "Новое сообщение · чат QA Start"
                : "Ответ наставника · QA Start",
            ...email,
          },
          { idempotencyKey: `mentor-chat/${item.id}` },
        );
        if (sendError) throw new Error(sendError.message);
        await supabaseAdmin
          .from("chat_email_outbox")
          .update({ status: "sent", last_error: null })
          .eq("id", item.id);
      } catch (error) {
        const attempts = item.attempts + 1;
        await supabaseAdmin
          .from("chat_email_outbox")
          .update({
            status: attempts >= 5 ? "failed" : "pending",
            available_at: new Date(
              Date.now() + Math.min(60 * 60_000, 30_000 * 2 ** attempts),
            ).toISOString(),
            last_error: String(error).slice(0, 500),
          })
          .eq("id", item.id);
        console.error("Не удалось отправить уведомление чата", { id: item.id, attempts, error });
      }
    }
  } catch (error) {
    console.error("Не удалось обработать очередь уведомлений чата", error);
  } finally {
    outboxProcessing = false;
    const { count } = await supabaseAdmin
      .from("chat_email_outbox")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    if ((count ?? 0) > 0) scheduleOutboxProcessing();
  }
}

let outboxTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleOutboxProcessing() {
  if (outboxTimer) return;
  outboxTimer = setTimeout(() => {
    outboxTimer = null;
    void processChatEmailOutbox();
  }, 31_000);
  if ("unref" in outboxTimer) outboxTimer.unref();
}
export const sendMentorChatMessage = createServerFn({ method: "POST" })
  .inputValidator((input) => sendSchema.parse(input))
  .handler(async ({ data }) => {
    const actor = await getActor(data);
    if (actor.kind === "admin") throw new Error("Для ответа используй админ-панель чата.");
    const body = cleanBody(data.body);
    if (!body && !data.attachments.length) throw new Error("Напиши сообщение или добавь файл.");
    const name = data.name ? cleanName(data.name) : undefined;
    if (actor.kind === "guest" && !name) throw new Error("Укажи имя, чтобы отправить сообщение.");
    const email = data.email?.trim().toLowerCase() || undefined;
    const conversationId = await getOrCreateConversation({
      actor,
      guestToken: data.guestToken,
      name,
      email,
    });
    if (data.attachments.some((file) => !file.path.startsWith(`${conversationId}/`)))
      throw new Error("Одно из вложений не относится к этому диалогу.");
    const { data: duplicate, error: duplicateError } = await supabaseAdmin
      .from("mentor_messages")
      .select(
        "id,conversation_id,sender_id,sender_role,sender_name,body,attachments,created_at,read_at,client_request_id",
      )
      .eq("conversation_id", conversationId)
      .eq("client_request_id", data.requestId)
      .maybeSingle();
    if (duplicateError) throw duplicateError;
    if (duplicate) {
      return { message: duplicate };
    }

    const role = actor.kind === "guest" ? "guest" : "student";
    const { data: recent, error: recentError } = await supabaseAdmin
      .from("mentor_messages")
      .select("created_at")
      .eq("conversation_id", conversationId)
      .eq("sender_role", role)
      .gte("created_at", new Date(Date.now() - 60_000).toISOString())
      .order("created_at", { ascending: false });
    if (recentError) throw recentError;
    if (
      (recent?.length ?? 0) >= 10 ||
      (recent?.[0] && Date.now() - Date.parse(recent[0].created_at) < 1500)
    ) {
      throw new Error("Подожди немного перед следующим сообщением.");
    }

    let senderId: string | null = null;
    let senderName = name || "Гость";
    let recipientEmail = email;
    if (actor.kind === "student") {
      senderId = actor.userId;
      const [{ data: profile }, { data: authUser }] = await Promise.all([
        supabaseAdmin.from("profiles").select("full_name").eq("id", actor.userId).maybeSingle(),
        supabaseAdmin.auth.admin.getUserById(actor.userId),
      ]);
      senderName =
        profile?.full_name?.trim() ||
        authUser.user?.user_metadata?.full_name ||
        authUser.user?.email ||
        "Ученик";
      recipientEmail = authUser.user?.email ?? undefined;
    }
    const { data: message, error: insertError } = await supabaseAdmin
      .from("mentor_messages")
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        sender_role: role,
        sender_name: senderName,
        client_request_id: data.requestId,
        body: body || messagePreview(body, data.attachments),
        attachments: data.attachments,
      })
      .select(
        "id,conversation_id,sender_id,sender_role,sender_name,body,attachments,created_at,read_at,client_request_id",
      )
      .single();
    if (insertError) throw insertError;
    const preview = messagePreview(body, data.attachments);
    await runChatSideEffect("Не удалось обновить диалог после сообщения", async () => {
      const { error } = await supabaseAdmin
        .from("mentor_conversations")
        .update({ last_message_at: message.created_at, archived_at: null })
        .eq("id", conversationId);
      if (error) throw error;
    });
    await runChatSideEffect("Не удалось создать уведомление администраторам о сообщении", () =>
      notifyAdminsMentorChatMessage({ id: message.id, conversationId, senderName, body: preview }),
    );
    await runChatSideEffect("Не удалось поставить уведомление о сообщении в очередь", () =>
      queueEmail({
        conversationId,
        kind: "admin",
        email: "qastart.school@yandex.ru",
        senderName,
        preview,
      }),
    );
    if (actor.kind === "guest" && recipientEmail) {
      await runChatSideEffect("Не удалось сохранить email гостя чата", async () => {
        const { error } = await supabaseAdmin
          .from("mentor_conversations")
          .update({ guest_email: recipientEmail })
          .eq("id", conversationId);
        if (error) throw error;
      });
    }
    if (actor.kind === "student" && recipientEmail) {
      await runChatSideEffect("Не удалось поставить уведомление ученику в очередь", () =>
        queueEmail({
          conversationId,
          kind: "student",
          email: recipientEmail!,
          senderName,
          preview,
        }),
      );
    }
    scheduleOutboxProcessing();
    return { message };
  });

export const replyToMentorConversation = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: accessTokenSchema,
        conversationId: conversationIdSchema,
        body: z.string().max(4000).default(""),
        attachments: chatAttachmentsSchema,
        requestId: requestIdSchema,
      })
      .refine(
        (input) => input.body.trim().length > 0 || input.attachments.length > 0,
        "Напиши сообщение или добавь файл.",
      )
      .parse(input),
  )
  .handler(async ({ data }) => {
    const actor = await getActor({ accessToken: data.accessToken });
    if (actor.kind !== "admin") throw new Error("Недостаточно прав для ответа в чате.");
    const body = cleanBody(data.body);
    if (!body && !data.attachments.length) throw new Error("Напиши сообщение или добавь файл.");
    const [{ data: adminProfile }, { data: conversation, error: conversationError }] =
      await Promise.all([
        supabaseAdmin.from("profiles").select("full_name").eq("id", actor.userId).maybeSingle(),
        supabaseAdmin
          .from("mentor_conversations")
          .select("id,student_id,guest_email,guest_name")
          .eq("id", data.conversationId)
          .maybeSingle(),
      ]);
    if (conversationError) throw conversationError;
    if (!conversation) throw new Error("Диалог не найден.");
    if (data.attachments.some((file) => !file.path.startsWith(`${data.conversationId}/`)))
      throw new Error("Одно из вложений не относится к этому диалогу.");
    const { data: duplicate, error: duplicateError } = await supabaseAdmin
      .from("mentor_messages")
      .select(
        "id,conversation_id,sender_id,sender_role,sender_name,body,attachments,created_at,read_at,client_request_id",
      )
      .eq("conversation_id", data.conversationId)
      .eq("client_request_id", data.requestId)
      .maybeSingle();
    if (duplicateError) throw duplicateError;
    if (duplicate) return { message: duplicate };
    const senderName = adminProfile?.full_name?.trim() || "Наставник QA Start";
    const { data: message, error: insertError } = await supabaseAdmin
      .from("mentor_messages")
      .insert({
        conversation_id: data.conversationId,
        sender_id: actor.userId,
        sender_role: "mentor",
        sender_name: senderName,
        client_request_id: data.requestId,
        body: body || messagePreview(body, data.attachments),
        attachments: data.attachments,
      })
      .select(
        "id,conversation_id,sender_id,sender_role,sender_name,body,attachments,created_at,read_at,client_request_id",
      )
      .single();
    if (insertError) throw insertError;
    await runChatSideEffect("Не удалось выполнить обработку после ответа наставника", async () => {
      const { error: conversationUpdateError } = await supabaseAdmin
        .from("mentor_conversations")
        .update({ last_message_at: message.created_at, archived_at: null })
        .eq("id", data.conversationId);
      if (conversationUpdateError) throw conversationUpdateError;
      let recipientEmail = conversation.guest_email;
      if (conversation.student_id) {
        const { data: user, error: userError } = await supabaseAdmin.auth.admin.getUserById(
          conversation.student_id,
        );
        if (userError) throw userError;
        recipientEmail = user.user?.email ?? null;
      }
      if (recipientEmail) {
        await queueEmail({
          conversationId: data.conversationId,
          kind: conversation.student_id ? "student" : "guest",
          email: recipientEmail,
          senderName,
          preview: messagePreview(body, data.attachments),
        });
        scheduleOutboxProcessing();
      }
    });
    return { message };
  });

export const markMentorConversationRead = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: accessTokenSchema.optional(),
        guestToken: guestTokenSchema.optional(),
        conversationId: conversationIdSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const actor = await getActor(data);
    const { data: conversation, error } = await supabaseAdmin
      .from("mentor_conversations")
      .select("id,student_id,guest_token_hash")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (error) throw error;
    if (!conversation) return { marked: false };
    if (actor.kind === "admin") {
      const { error: markError } = await supabaseAdmin
        .from("mentor_messages")
        .update({ read_at: new Date().toISOString() })
        .eq("conversation_id", data.conversationId)
        .neq("sender_role", "mentor")
        .is("read_at", null);
      if (markError) throw markError;
    } else {
      const allowed =
        actor.kind === "student"
          ? conversation.student_id === actor.userId
          : conversation.student_id === null &&
            conversation.guest_token_hash === actor.guestTokenHash;
      if (!allowed) throw new Error("Нет доступа к этому диалогу.");
      const { error: markError } = await supabaseAdmin
        .from("mentor_messages")
        .update({ read_at: new Date().toISOString() })
        .eq("conversation_id", data.conversationId)
        .eq("sender_role", "mentor")
        .is("read_at", null);
      if (markError) throw markError;
    }
    return { marked: true };
  });

export const getMentorChatUnreadCount = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ accessToken: accessTokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const actor = await getActor({ accessToken: data.accessToken });
    if (actor.kind !== "admin") throw new Error("Недостаточно прав.");
    const { count, error } = await supabaseAdmin
      .from("mentor_messages")
      .select("id", { count: "exact", head: true })
      .neq("sender_role", "mentor")
      .is("read_at", null);
    if (error) throw error;
    return { count: count ?? 0 };
  });

export const listAdminMentorConversations = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ accessToken: accessTokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const actor = await getActor({ accessToken: data.accessToken });
    if (actor.kind !== "admin") throw new Error("Недостаточно прав.");
    const { data: conversations, error } = await supabaseAdmin
      .from("mentor_conversations")
      .select("id,student_id,guest_name,guest_email,archived_at,created_at,last_message_at")
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(500);
    if (error) throw error;
    const ids = (conversations ?? []).map((item) => item.id);
    if (!ids.length) return { conversations: [] };
    const [{ data: summaries, error: summariesError }, { data: profiles, error: profilesError }] =
      await Promise.all([
        supabaseAdmin.rpc("admin_mentor_chat_summaries", { p_conversation_ids: ids }),
        supabaseAdmin
          .from("profiles")
          .select("id,full_name,login")
          .in(
            "id",
            (conversations ?? []).flatMap((item) => (item.student_id ? [item.student_id] : [])),
          ),
      ]);
    if (summariesError) throw summariesError;
    if (profilesError) throw profilesError;
    const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
    const summaryMap = new Map(
      (summaries ?? []).map((summary) => [summary.conversation_id, summary]),
    );
    return {
      conversations: (conversations ?? []).map((conversation) => ({
        ...conversation,
        profile: conversation.student_id ? (profileMap.get(conversation.student_id) ?? null) : null,
        latestMessage: summaryMap.get(conversation.id)
          ? {
              id: summaryMap.get(conversation.id)!.latest_message_id,
              conversation_id: conversation.id,
              sender_role: summaryMap.get(conversation.id)!.latest_sender_role,
              sender_name: summaryMap.get(conversation.id)!.latest_sender_name,
              body: summaryMap.get(conversation.id)!.latest_body,
              created_at: summaryMap.get(conversation.id)!.latest_created_at,
              read_at: summaryMap.get(conversation.id)!.latest_read_at,
            }
          : null,
        unreadCount: Number(summaryMap.get(conversation.id)?.unread_count ?? 0),
      })),
    };
  });

export const archiveMentorConversation = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ accessToken: accessTokenSchema, conversationId: conversationIdSchema }).parse(input),
  )
  .handler(async ({ data }) => {
    const actor = await getActor({ accessToken: data.accessToken });
    if (actor.kind !== "admin") throw new Error("Недостаточно прав.");
    const { error } = await supabaseAdmin
      .from("mentor_conversations")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", data.conversationId);
    if (error) throw error;
    return { archived: true };
  });

export const listMentorConversationMessages = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: accessTokenSchema,
        conversationId: conversationIdSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const actor = await getActor({ accessToken: data.accessToken });
    if (actor.kind !== "admin") throw new Error("Недостаточно прав.");
    const { data: conversation, error } = await supabaseAdmin
      .from("mentor_conversations")
      .select("id")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (error) throw error;
    if (!conversation) throw new Error("Диалог не найден.");
    return { messages: await readMessages(data.conversationId) };
  });
