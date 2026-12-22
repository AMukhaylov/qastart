import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { renderAdminEmail } from "@/lib/admin-email";
import { Resend } from "resend";
import webpush from "web-push";

type NotificationType =
  | "homework_approved"
  | "homework_rework"
  | "homework_mentor_comment"
  | "homework_submitted"
  | "homework_resubmitted"
  | "course_application_submitted"
  | "course_payment_reported"
  | "course_payment_rejected"
  | "student_registered"
  | "course_payment_confirmed"
  | "meeting_booked"
  | "meeting_changed"
  | "meeting_cancelled"
  | "meeting_link_added"
  | "mentor_chat_message";

type NotificationInput = {
  recipientUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  eventKey: string;
  metadata?: Record<string, string | number | boolean | null>;
};

export async function createNotification(input: NotificationInput) {
  const { data, error } = await supabaseAdmin
    .from("notifications")
    .upsert(
      {
        recipient_user_id: input.recipientUserId,
        type: input.type,
        title: input.title,
        body: input.body,
        link: input.link,
        metadata: input.metadata ?? {},
        event_key: input.eventKey,
      },
      { onConflict: "event_key", ignoreDuplicates: true },
    )
    .select("id");
  if (error) throw error;
  if (!data?.length) return false;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return true;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:support@startqa.ru",
    publicKey,
    privateKey,
  );
  const { data: subscriptions } = await supabaseAdmin
    .from("web_push_subscriptions")
    .select("id,endpoint,p256dh,auth")
    .eq("user_id", input.recipientUserId);
  await Promise.all(
    (subscriptions ?? []).map(async (subscription) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          JSON.stringify({
            title: input.title,
            body: input.body,
            link: input.link,
            metadata: input.metadata ?? {},
          }),
        );
      } catch (error) {
        if ([404, 410].includes((error as { statusCode?: number }).statusCode ?? 0)) {
          await supabaseAdmin.from("web_push_subscriptions").delete().eq("id", subscription.id);
        }
      }
    }),
  );
  return true;
}

type HomeworkContext = { submissionId: string; userId: string; lessonId: string };

async function getHomeworkContext(context: HomeworkContext) {
  const [{ data: lesson, error: lessonError }, { data: profile, error: profileError }] =
    await Promise.all([
      supabaseAdmin.from("lessons").select("day_number,title").eq("id", context.lessonId).single(),
      supabaseAdmin.from("profiles").select("full_name").eq("id", context.userId).maybeSingle(),
    ]);
  if (lessonError || !lesson) throw lessonError ?? new Error("Урок не найден");
  if (profileError) throw profileError;
  return { lesson, studentName: profile?.full_name?.trim() || "Ученик" };
}

export async function notifyStudentHomeworkStatus(
  context: HomeworkContext,
  status: "approved" | "rejected",
) {
  const { lesson } = await getHomeworkContext(context);
  const approved = status === "approved";
  await createNotification({
    recipientUserId: context.userId,
    type: approved ? "homework_approved" : "homework_rework",
    title: approved ? "Домашнее задание принято" : "Домашнее задание на доработке",
    body: approved
      ? `День ${lesson.day_number}: «${lesson.title}». Наставник принял вашу работу.`
      : `День ${lesson.day_number}: «${lesson.title}». Откройте урок и посмотрите комментарий наставника.`,
    link: `/lessons/${lesson.day_number}?focus=homework`,
    eventKey: `homework:${context.submissionId}:${approved ? "approved" : "rework"}`,
    metadata: {
      targetType: "homework_submission",
      targetId: context.submissionId,
      lessonDay: lesson.day_number,
      lessonId: context.lessonId,
      studentId: context.userId,
    },
  });
}

export async function notifyAdminsHomeworkSubmitted(
  context: HomeworkContext,
  resubmitted: boolean,
) {
  const [{ lesson, studentName }, { data: admins, error }] = await Promise.all([
    getHomeworkContext(context),
    supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin"),
  ]);
  if (error) throw error;
  await Promise.all(
    (admins ?? []).map((admin) =>
      createNotification({
        recipientUserId: admin.user_id,
        type: resubmitted ? "homework_resubmitted" : "homework_submitted",
        title: resubmitted ? "ДЗ отправлено повторно" : "Новое домашнее задание",
        body: `${studentName} · День ${lesson.day_number}: «${lesson.title}». ${
          resubmitted ? "Работа отправлена после доработки." : "Работа ждёт проверки."
        }`,
        link: `/admin/homework?submission=${context.submissionId}`,
        eventKey: `homework:${context.submissionId}:${resubmitted ? "resubmitted" : "submitted"}:admin:${admin.user_id}`,
        metadata: {
          targetType: "homework_submission",
          targetId: context.submissionId,
          lessonDay: lesson.day_number,
          lessonId: context.lessonId,
          studentId: context.userId,
          studentName,
        },
      }),
    ),
  );
}

export async function notifyAdminsCourseApplication(application: { id: string; name: string }) {
  const { data: admins, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (error) throw error;

  await Promise.all(
    (admins ?? []).map((admin) =>
      createNotification({
        recipientUserId: admin.user_id,
        type: "course_application_submitted",
        title: "Новая заявка на Поток 0",
        body: `${application.name} оставил(а) заявку на бесплатное обучение.`,
        link: "/admin/applications",
        eventKey: `course_application:${application.id}:admin:${admin.user_id}`,
        metadata: {
          targetType: "course_application",
          targetId: application.id,
          applicantName: application.name,
        },
      }),
    ),
  );
}

export async function notifyAdminsMentorChatMessage(message: {
  id: string;
  conversationId: string;
  senderName: string;
  body: string;
}) {
  const { data: admins, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (error) throw error;
  const preview = message.body.trim().replace(/\s+/g, " ").slice(0, 180) || "Новое сообщение";
  await Promise.all(
    (admins ?? []).map((admin) =>
      createNotification({
        recipientUserId: admin.user_id,
        type: "mentor_chat_message",
        title: "Новое сообщение в чате",
        body: `${message.senderName}: ${preview}`,
        link: `/admin/chat?conversation=${message.conversationId}`,
        eventKey: `mentor-chat:${message.id}:admin:${admin.user_id}`,
        metadata: {
          targetType: "mentor_chat",
          targetId: message.conversationId,
          conversationId: message.conversationId,
        },
      }),
    ),
  );
}

async function sendAdminEmailNotification(
  adminIds: string[],
  message: { subject: string; text: string; html: string },
  eventKey: string,
) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ADMIN_NOTIFICATION_FROM;
  if (!apiKey || !from) return;
  const resend = new Resend(apiKey);

  await Promise.all(
    adminIds.map(async (adminId) => {
      try {
        const { data, error } = await supabaseAdmin.auth.admin.getUserById(adminId);
        if (error) throw error;
        if (!data.user?.email) return;

        const { data: sentEmail, error: sendError } = await resend.emails.send(
          {
            from,
            to: [data.user.email],
            subject: message.subject,
            text: message.text,
            html: message.html,
          },
          { idempotencyKey: `admin-notification/${eventKey}/admin/${adminId}` },
        );
        if (sendError) throw new Error(`Resend: ${sendError.message}`);
        if (sentEmail?.id) console.info("Email администратору отправлен", { id: sentEmail.id });
      } catch (error) {
        console.error("Не удалось отправить email администратору", error);
      }
    }),
  );
}

export async function notifyAdminsStudentRegistered(input: {
  userId: string;
  studentName: string;
  login: string;
}) {
  const { data: admins, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (error) throw error;

  const adminIds = (admins ?? []).map((admin) => admin.user_id);
  const notificationsCreated = await Promise.all(
    adminIds.map((adminId) =>
      createNotification({
        recipientUserId: adminId,
        type: "student_registered",
        title: "Зарегистрировался новый ученик",
        body: `${input.studentName} · ${input.login}. Откройте список студентов.`,
        link: "/admin/students",
        eventKey: `student-registered:${input.userId}:admin:${adminId}`,
        metadata: {
          targetType: "student",
          targetId: input.userId,
          studentId: input.userId,
          studentName: input.studentName,
          login: input.login,
        },
      }),
    ),
  );
  const notifiedAdminIds = adminIds.filter((_, index) => notificationsCreated[index]);
  if (notifiedAdminIds.length) {
    const email = renderAdminEmail({
      preheader: `Новый ученик: ${input.studentName}`,
      title: "К курсу присоединился новый ученик",
      description: "Новая учётная запись создана и готова к обучению.",
      fields: [
        { label: "Студент", value: input.studentName },
        { label: "Логин", value: input.login },
      ],
      actionLabel: "Открыть список студентов",
      actionUrl: "https://startqa.ru/admin/students",
    });
    await sendAdminEmailNotification(
      notifiedAdminIds,
      {
        subject: "Новый ученик QA Start",
        ...email,
      },
      `student-registered:${input.userId}`,
    );
  }
}

export async function sendStudentRegistrationCredentials(input: {
  userId: string;
  email: string;
  login: string;
  password: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ADMIN_NOTIFICATION_FROM;
  if (!apiKey || !from) {
    console.error("Не настроена отправка письма с данными регистрации ученика");
    return false;
  }

  const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (character) => {
      const entities: Record<string, string> = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };
      return entities[character] ?? character;
    });
  const login = escapeHtml(input.login);
  const email = escapeHtml(input.email);
  const password = escapeHtml(input.password);

  try {
    const { error } = await new Resend(apiKey).emails.send(
      {
        from,
        to: [input.email],
        subject: "Данные для входа в QA Start",
        text: [
          "Добро пожаловать в QA Start!",
          "Сохрани данные для входа:",
          `Логин: ${input.login}`,
          `Email: ${input.email}`,
          `Пароль: ${input.password}`,
          "Страница входа: https://startqa.ru/auth",
        ].join("\n\n"),
        html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#111827;max-width:640px;margin:auto"><h1 style="color:#2110e8">Ты в QA Start!</h1><p>Аккаунт создан. Сохрани данные для входа в личный кабинет:</p><table style="width:100%;border-collapse:collapse;background:#f3f1ff;border-radius:16px"><tr><td style="padding:14px 18px;color:#5b647a">Логин</td><td style="padding:14px 18px;font-weight:700">${login}</td></tr><tr><td style="padding:14px 18px;color:#5b647a;border-top:1px solid #ddd8ff">Email</td><td style="padding:14px 18px;font-weight:700;border-top:1px solid #ddd8ff">${email}</td></tr><tr><td style="padding:14px 18px;color:#5b647a;border-top:1px solid #ddd8ff">Пароль</td><td style="padding:14px 18px;font-weight:700;border-top:1px solid #ddd8ff">${password}</td></tr></table><p style="margin-top:24px"><a href="https://startqa.ru/auth" style="background:#321cff;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block">Войти в QA Start</a></p><p style="color:#5b647a">Если письмо не видно во входящих, проверь папку «Спам».</p></div>`,
      },
      { idempotencyKey: `student-registration-credentials/${input.userId}` },
    );
    if (error) {
      console.error("Resend не отправил письмо с данными регистрации", error.message);
      return false;
    }
    return true;
  } catch (error) {
    console.error(
      "Не удалось отправить письмо с данными регистрации ученика",
      error instanceof Error ? error.message : "Unknown email delivery error",
    );
    return false;
  }
}

export async function notifyAdminsStudentPaymentReported(input: {
  requestId: string;
  userId: string;
  studentName: string;
  priceKopecks: number;
}) {
  const { data: admins, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (error) throw error;

  const price = new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(input.priceKopecks / 100);

  const adminIds = (admins ?? []).map((admin) => admin.user_id);
  const notificationsCreated = await Promise.all(
    adminIds.map((adminId) =>
      createNotification({
        recipientUserId: adminId,
        type: "course_payment_reported",
        title: "Студент сообщил об оплате",
        body: `${input.studentName} · ${price}. Проверьте оплату и отметьте её в разделе студентов.`,
        link: "/admin/students",
        eventKey: `course-payment:${input.requestId}:reported:${adminId}`,
        metadata: {
          targetType: "student_payment_request",
          targetId: input.requestId,
          studentId: input.userId,
          studentName: input.studentName,
        },
      }),
    ),
  );
  const notifiedAdminIds = adminIds.filter((_, index) => notificationsCreated[index]);
  if (notifiedAdminIds.length) {
    const email = renderAdminEmail({
      preheader: `${input.studentName} сообщил(а) об оплате курса на ${price}`,
      title: "Студент сообщил об оплате",
      description:
        "Перевод ожидает ручной проверки. После проверки отметьте оплату в админ-панели.",
      fields: [
        { label: "Студент", value: input.studentName },
        { label: "Сумма курса", value: price },
      ],
      actionLabel: "Проверить оплату",
      actionUrl: "https://startqa.ru/admin/students",
    });
    await sendAdminEmailNotification(
      notifiedAdminIds,
      {
        subject: "Студент сообщил об оплате курса",
        ...email,
      },
      `course-payment:${input.requestId}:reported`,
    );
  }
}

export async function notifyAdminsCourseOrderPaymentReported(input: {
  orderId: string;
  userId: string;
  studentName: string;
  login: string;
  priceKopecks: number;
}) {
  const { data: admins, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (error) throw error;

  const price = new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(input.priceKopecks / 100);
  const adminIds = (admins ?? []).map((admin) => admin.user_id);
  const notificationsCreated = await Promise.all(
    adminIds.map((adminId) =>
      createNotification({
        recipientUserId: adminId,
        type: "course_payment_reported",
        title: "Студент сообщил об оплате",
        body: `${input.studentName} · ${price}. Проверьте заказ в разделе оплат.`,
        link: "/admin/commerce",
        eventKey: `course-order:${input.orderId}:reported:admin:${adminId}`,
        metadata: {
          targetType: "course_order",
          targetId: input.orderId,
          studentId: input.userId,
          studentName: input.studentName,
          login: input.login,
        },
      }),
    ),
  );
  const notifiedAdminIds = adminIds.filter((_, index) => notificationsCreated[index]);
  if (!notifiedAdminIds.length) return;

  const email = renderAdminEmail({
    preheader: `${input.studentName} сообщил(а) об оплате курса на ${price}`,
    title: "Поступило сообщение об оплате",
    description:
      "Перевод ожидает ручной проверки. Подтверждение оплаты и открытие доступа остаются за администратором.",
    fields: [
      { label: "Студент", value: input.studentName },
      { label: "Логин", value: input.login },
      { label: "Сумма заказа", value: price },
      { label: "Заказ", value: input.orderId.slice(0, 8).toUpperCase() },
    ],
    actionLabel: "Открыть заказы на оплату",
    actionUrl: "https://startqa.ru/admin/commerce",
  });
  await sendAdminEmailNotification(
    notifiedAdminIds,
    { subject: "Оплата курса ожидает проверки", ...email },
    `course-order:${input.orderId}:reported`,
  );
}

export async function notifyAdminsStudentPasswordRecovered(input: { userId: string }) {
  const [{ data: profile, error: profileError }, { data: admins, error: adminsError }] =
    await Promise.all([
      supabaseAdmin.from("profiles").select("full_name,login").eq("id", input.userId).maybeSingle(),
      supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin"),
    ]);
  if (profileError) throw profileError;
  if (adminsError) throw adminsError;

  const adminIds = (admins ?? []).map((admin) => admin.user_id);
  const name = profile?.full_name?.trim() || "Студент";
  const login = profile?.login || "—";
  const email = renderAdminEmail({
    preheader: `${name} восстановил(а) доступ к аккаунту`,
    title: "Пароль ученика обновлён",
    description: "Ученик завершил восстановление доступа и может снова войти в QA Start.",
    fields: [
      { label: "Студент", value: name },
      { label: "Логин", value: login },
    ],
    actionLabel: "Открыть список студентов",
    actionUrl: "https://startqa.ru/admin/students",
  });
  const day = new Date().toISOString().slice(0, 10);
  await sendAdminEmailNotification(
    adminIds,
    { subject: "Ученик восстановил доступ к аккаунту", ...email },
    `student-password-recovered:${input.userId}:${day}`,
  );
}

export async function notifyStudentPaymentRejected(input: { requestId: string; userId: string }) {
  await createNotification({
    recipientUserId: input.userId,
    type: "course_payment_rejected",
    title: "Оплата курса не подтверждена",
    body: "Перевод пока не найден. Проверь оплату и отправь сообщение об оплате ещё раз.",
    link: "/dashboard#full-course",
    eventKey: `course-payment:${input.requestId}:rejected:${input.userId}`,
    metadata: {
      targetType: "student_payment_request",
      targetId: input.requestId,
    },
  });
}

export async function notifyStudentPaymentConfirmed(input: { orderId: string; userId: string }) {
  await createNotification({
    recipientUserId: input.userId,
    type: "course_payment_confirmed",
    title: "Оплата курса подтверждена",
    body: "Полный доступ к материалам курса открыт. Можно продолжать обучение.",
    link: "/dashboard#full-course",
    eventKey: `course-payment:${input.orderId}:confirmed:${input.userId}`,
    metadata: {
      targetType: "course_order",
      targetId: input.orderId,
    },
  });
}

export async function notifyStudentMentorComment(context: HomeworkContext, messageId: string) {
  const { lesson } = await getHomeworkContext(context);
  await createNotification({
    recipientUserId: context.userId,
    type: "homework_mentor_comment",
    title: "Новый комментарий наставника",
    body: `День ${lesson.day_number}: «${lesson.title}». Наставник оставил комментарий к домашнему заданию.`,
    link: `/lessons/${lesson.day_number}?focus=homework`,
    eventKey: `homework:${context.submissionId}:mentor-comment:${messageId}`,
    metadata: {
      targetType: "homework_submission",
      targetId: context.submissionId,
      lessonDay: lesson.day_number,
      lessonId: context.lessonId,
      studentId: context.userId,
    },
  });
}
