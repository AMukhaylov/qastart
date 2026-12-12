import { supabaseAdmin } from "@/integrations/supabase/client.server";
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
  | "meeting_link_added";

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

async function sendAdminEmailNotification(
  adminIds: string[],
  message: { subject: string; text: string },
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
    await sendAdminEmailNotification(
      notifiedAdminIds,
      {
        subject: `Новый ученик QA Start: ${input.studentName}`,
        text: `Зарегистрировался новый ученик.\n\nИмя: ${input.studentName}\nЛогин: ${input.login}\n\nСписок студентов: https://startqa.ru/admin/students`,
      },
      `student-registered:${input.userId}`,
    );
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
    await sendAdminEmailNotification(
      notifiedAdminIds,
      {
        subject: `Студент сообщил об оплате курса: ${input.studentName}`,
        text: `${input.studentName} сообщил(а) об оплате курса на сумму ${price}. Проверьте перевод в разделе студентов: https://startqa.ru/admin/students`,
      },
      `course-payment:${input.requestId}:reported`,
    );
  }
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
