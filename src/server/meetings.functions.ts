/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getRolesForAccessToken,
  getUserIdForAccessToken,
  listAllAuthUsers,
} from "./admin-auth.server";
import { createNotification } from "./notifications.server";

const access = z.object({ accessToken: z.string().min(20) });
const uuid = z.string().uuid();
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => !value || /^https:\/\//i.test(value), "Ссылка должна начинаться с https://");

function studentSupabase(accessToken: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Не настроено подключение к базе данных");
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
const meetingFields = {
  id: uuid.nullable().optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).default(""),
  meetingUrl: httpsUrl.default(""),
  recordingUrl: httpsUrl.default(""),
  startsAt: z.string().datetime().nullable(),
  durationMinutes: z.number().int().min(15).max(240).default(60),
  isPublished: z.boolean().default(false),
  groupIds: z.array(uuid).max(100).default([]),
  studentIds: z.array(uuid).max(1000).default([]),
};

async function assertAdmin(accessToken: string) {
  const roles = await getRolesForAccessToken(accessToken);
  if (!roles.includes("admin")) throw new Error("Недостаточно прав");
  return getUserIdForAccessToken(accessToken);
}

async function activeStudents() {
  const [users, { data: roles, error: roleError }, { data: profiles, error: profileError }] =
    await Promise.all([
      listAllAuthUsers(),
      supabaseAdmin.from("user_roles").select("user_id,role"),
      supabaseAdmin.from("profiles").select("id,full_name,login"),
    ]);
  if (roleError) throw roleError;
  if (profileError) throw profileError;
  const admins = new Set(
    (roles ?? []).filter((row) => row.role === "admin").map((row) => row.user_id),
  );
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  return users
    .filter((user) => !user.banned_until && !admins.has(user.id))
    .map((user) => ({
      id: user.id,
      full_name: profileById.get(user.id)?.full_name ?? null,
      login: profileById.get(user.id)?.login ?? "",
    }));
}

async function notifyUsers(
  recipientIds: string[],
  input: {
    type: "meeting_booked" | "meeting_changed" | "meeting_cancelled" | "meeting_link_added";
    title: string;
    body: string;
    eventKey: string;
    targetId: string;
    targetType?: "consultation" | "meeting";
  },
) {
  const results = await Promise.allSettled(
    [...new Set(recipientIds)].map((recipientUserId) =>
      createNotification({
        recipientUserId,
        type: input.type,
        title: input.title,
        body: input.body,
        link: "/dashboard#mentor-card",
        eventKey: `${input.eventKey}:${recipientUserId}`,
        metadata: { targetType: input.targetType ?? "consultation", targetId: input.targetId },
      }),
    ),
  );
  for (const result of results)
    if (result.status === "rejected") {
      console.error("Не удалось отправить уведомление о консультации", result.reason);
    }
}

async function adminIds() {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (error) throw error;
  return (data ?? []).map((row) => row.user_id);
}

async function meetingRecipientIds(meetingId: string) {
  const [directResult, groupResult, allStudents] = await Promise.all([
    (supabaseAdmin as any)
      .from("meeting_students")
      .select("student_id")
      .eq("meeting_id", meetingId),
    (supabaseAdmin as any).from("meeting_groups").select("group_id").eq("meeting_id", meetingId),
    activeStudents(),
  ]);
  if (directResult.error) throw directResult.error;
  if (groupResult.error) throw groupResult.error;
  const directIds = (directResult.data ?? []).map((row: any) => row.student_id as string);
  const groupIds = (groupResult.data ?? []).map((row: any) => row.group_id as string);
  if (!directIds.length && !groupIds.length) return allStudents.map((student) => student.id);
  if (!groupIds.length) return directIds;
  const { data: members, error } = await (supabaseAdmin as any)
    .from("group_students")
    .select("student_id")
    .in("group_id", groupIds);
  if (error) throw error;
  return [
    ...new Set([...directIds, ...(members ?? []).map((row: any) => row.student_id as string)]),
  ];
}

async function getMeetingAudience(meetingIds: string[], userId: string) {
  if (!meetingIds.length)
    return {
      directIds: new Set<string>(),
      groupMeetingIds: new Set<string>(),
      noAudienceIds: new Set<string>(),
    };
  const [
    { data: direct, error: directError },
    { data: groupLinks, error: groupError },
    { data: membership, error: membershipError },
  ] = await Promise.all([
    supabaseAdmin
      .from("meeting_students" as any)
      .select("meeting_id,student_id")
      .in("meeting_id", meetingIds),
    supabaseAdmin
      .from("meeting_groups" as any)
      .select("meeting_id,group_id")
      .in("meeting_id", meetingIds),
    supabaseAdmin
      .from("group_students" as any)
      .select("group_id")
      .eq("student_id", userId),
  ]);
  if (directError) throw directError;
  if (groupError) throw groupError;
  if (membershipError) throw membershipError;
  const assignedDirect = new Set(
    (direct ?? [])
      .filter((row: any) => row.student_id === userId)
      .map((row: any) => row.meeting_id),
  );
  const memberGroups = new Set((membership ?? []).map((row: any) => row.group_id));
  const assignedGroups = new Set(
    (groupLinks ?? [])
      .filter((row: any) => memberGroups.has(row.group_id))
      .map((row: any) => row.meeting_id),
  );
  const configured = new Set([
    ...(direct ?? []).map((row: any) => row.meeting_id),
    ...(groupLinks ?? []).map((row: any) => row.meeting_id),
  ]);
  return {
    directIds: assignedDirect,
    groupMeetingIds: assignedGroups,
    noAudienceIds: new Set(meetingIds.filter((id) => !configured.has(id))),
  };
}

type MeetingRow = {
  id: string;
  position: number;
  title: string;
  description: string;
  meeting_url: string;
  recording_url: string | null;
  starts_at: string | null;
  duration_minutes: number;
  status: string;
  is_published: boolean;
  archived_at?: string | null;
  created_at?: string;
  updated_at?: string;
  groupIds?: string[];
  studentIds?: string[];
};
type SlotRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  is_closed: boolean;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};
type SettingsRow = {
  consultations_per_course: number;
  duration_minutes: number;
  cancellation_notice_hours: number;
};
type BookingRow = {
  id: string;
  student_id: string;
  slot_id: string;
  topic: string;
  meeting_url: string;
  status: string;
  credit_deducted: boolean;
  created_at: string;
  updated_at?: string;
  consultation_slots: SlotRow;
  student?: { id: string; full_name: string | null; login: string } | null;
};
type GroupRow = {
  id: string;
  name: string;
  archived_at: string | null;
  group_students: { student_id: string }[];
};
type StudentMeetingPortalData = {
  meetings: MeetingRow[];
  consultations: BookingRow[];
  slots: SlotRow[];
  settings: SettingsRow;
  hasAccess: boolean;
  remaining: number;
  studentId: string;
};
type AdminMeetingWorkspace = {
  actorId: string;
  meetings: MeetingRow[];
  slots: SlotRow[];
  consultations: BookingRow[];
  settings: SettingsRow;
  groups: GroupRow[];
  students: Awaited<ReturnType<typeof activeStudents>>;
};

export const listPublishedMeetings = createServerFn({ method: "POST" })
  .inputValidator((data) => access.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const { data: meetings, error } = await supabaseAdmin
      .from("course_meetings")
      .select(
        "id,position,title,description,meeting_url,recording_url,starts_at,duration_minutes,status,is_published,created_at,updated_at",
      )
      .eq("is_published", true)
      .eq("status", "scheduled")
      .is("archived_at", null)
      .order("starts_at", { ascending: true });
    if (error) throw error;
    const list = meetings ?? [];
    const audience = await getMeetingAudience(
      list.map((meeting) => meeting.id),
      userId,
    );
    return list.filter(
      (meeting) =>
        audience.directIds.has(meeting.id) ||
        audience.groupMeetingIds.has(meeting.id) ||
        audience.noAudienceIds.has(meeting.id),
    );
  });

export const listStudentMeetingPortal = createServerFn({ method: "POST" })
  .inputValidator((data) => access.parse(data))
  .handler(async ({ data }): Promise<StudentMeetingPortalData> => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const [
      { data: enrollment, error: enrollmentError },
      { data: settings, error: settingsError },
      meetingsResult,
      slotsResult,
      bookingsResult,
    ] = await Promise.all([
      (supabaseAdmin as any)
        .from("course_enrollments")
        .select("kind,status,access_until,order_id")
        .eq("user_id", userId)
        .maybeSingle(),
      supabaseAdmin
        .from("consultation_settings")
        .select("consultations_per_course,duration_minutes,cancellation_notice_hours")
        .eq("id", true)
        .single(),
      supabaseAdmin
        .from("course_meetings")
        .select(
          "id,position,title,description,meeting_url,recording_url,starts_at,duration_minutes,status,is_published",
        )
        .eq("is_published", true)
        .eq("status", "scheduled")
        .is("archived_at", null)
        .order("starts_at"),
      supabaseAdmin
        .from("consultation_slots")
        .select("id,starts_at,ends_at,is_closed")
        .gte("starts_at", new Date(Date.now() - 45 * 86400000).toISOString())
        .order("starts_at")
        .limit(1000),
      supabaseAdmin
        .from("individual_consultations")
        .select(
          "id,student_id,slot_id,topic,meeting_url,status,credit_deducted,created_at,consultation_slots(id,starts_at,ends_at,is_closed)",
        )
        .eq("student_id", userId)
        .order("created_at", { ascending: false }),
    ]);
    if (enrollmentError) throw enrollmentError;
    if (settingsError) throw settingsError;
    if (meetingsResult.error) throw meetingsResult.error;
    if (slotsResult.error) throw slotsResult.error;
    if (bookingsResult.error) throw bookingsResult.error;
    let paidOrder = false;
    if (enrollment?.order_id) {
      const { data: order, error } = await (supabaseAdmin as any)
        .from("course_orders")
        .select("status")
        .eq("id", enrollment.order_id)
        .maybeSingle();
      if (error) throw error;
      paidOrder = order?.status === "paid";
    }
    const meetings = meetingsResult.data ?? [];
    const audience = await getMeetingAudience(
      meetings.map((meeting) => meeting.id),
      userId,
    );
    const visibleMeetings = meetings.filter(
      (meeting) =>
        audience.directIds.has(meeting.id) ||
        audience.groupMeetingIds.has(meeting.id) ||
        audience.noAudienceIds.has(meeting.id),
    );
    const bookings = (bookingsResult.data ?? []) as any[];
    const hasAccess = paidOrder;
    const consumed = bookings.filter(
      (booking) => booking.status === "booked" || booking.credit_deducted,
    ).length;
    const slots = (slotsResult.data ?? []) as any[];
    const bookedSlotIds = new Set(
      bookings.filter((booking) => booking.status === "booked").map((booking) => booking.slot_id),
    );
    return {
      meetings: visibleMeetings,
      consultations: bookings,
      slots: hasAccess
        ? slots.filter(
            (slot) =>
              !slot.is_closed &&
              slot.starts_at > new Date().toISOString() &&
              !bookedSlotIds.has(slot.id),
          )
        : [],
      settings: settings as SettingsRow,
      hasAccess,
      remaining: Math.max(0, Number(settings.consultations_per_course) - consumed),
      studentId: userId,
    };
  });

export const listAdminMeetingWorkspace = createServerFn({ method: "POST" })
  .inputValidator((data) => access.parse(data))
  .handler(async ({ data }): Promise<AdminMeetingWorkspace> => {
    const actorId = await assertAdmin(data.accessToken);
    const [
      meetingsResult,
      slotsResult,
      bookingsResult,
      settingsResult,
      groupData,
      membershipsResult,
      studentData,
    ] = await Promise.all([
      supabaseAdmin
        .from("course_meetings")
        .select("*")
        .order("starts_at", { ascending: true, nullsFirst: false }),
      supabaseAdmin
        .from("consultation_slots")
        .select("*")
        .order("starts_at", { ascending: true })
        .limit(2000),
      supabaseAdmin
        .from("individual_consultations")
        .select(
          "id,student_id,slot_id,topic,meeting_url,status,credit_deducted,created_at,updated_at,consultation_slots(id,starts_at,ends_at,is_closed)",
        )
        .order("created_at", { ascending: false })
        .limit(2000),
      supabaseAdmin.from("consultation_settings").select("*").eq("id", true).single(),
      supabaseAdmin.from("student_groups").select("id,name,archived_at").order("name"),
      supabaseAdmin.from("group_students").select("group_id,student_id"),
      activeStudents(),
    ]);
    for (const result of [meetingsResult, slotsResult, bookingsResult, settingsResult])
      if (result.error) throw result.error;
    if (groupData.error) throw groupData.error;
    if (membershipsResult.error) throw membershipsResult.error;
    const meetings = meetingsResult.data ?? [];
    const meetingIds = meetings.map((meeting) => meeting.id);
    const [
      { data: groupLinks, error: groupLinkError },
      { data: studentLinks, error: studentLinkError },
    ] = await Promise.all([
      meetingIds.length
        ? supabaseAdmin
            .from("meeting_groups" as any)
            .select("meeting_id,group_id")
            .in("meeting_id", meetingIds)
        : { data: [], error: null },
      meetingIds.length
        ? supabaseAdmin
            .from("meeting_students" as any)
            .select("meeting_id,student_id")
            .in("meeting_id", meetingIds)
        : { data: [], error: null },
    ]);
    if (groupLinkError) throw groupLinkError;
    if (studentLinkError) throw studentLinkError;
    const profiles = new Map(studentData.map((student) => [student.id, student]));
    return {
      actorId,
      meetings: meetings.map((meeting) => ({
        ...meeting,
        groupIds: (groupLinks ?? [])
          .filter((row: any) => row.meeting_id === meeting.id)
          .map((row: any) => row.group_id),
        studentIds: (studentLinks ?? [])
          .filter((row: any) => row.meeting_id === meeting.id)
          .map((row: any) => row.student_id),
      })),
      slots: slotsResult.data ?? [],
      consultations: ((bookingsResult.data ?? []) as any[]).map((booking) => ({
        ...booking,
        student: profiles.get(booking.student_id) ?? null,
      })),
      settings: settingsResult.data as SettingsRow,
      groups: (groupData.data ?? []).map((group) => ({
        ...group,
        group_students: (membershipsResult.data ?? [])
          .filter((row) => row.group_id === group.id)
          .map((row) => ({ student_id: row.student_id })),
      })),
      students: studentData,
    };
  });

export const saveAdminMeeting = createServerFn({ method: "POST" })
  .inputValidator((data) => access.extend(meetingFields).parse(data))
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const { data: meetingId, error } = await (supabaseAdmin as any).rpc(
      "admin_save_course_meeting",
      {
        p_actor_id: actorId,
        p_id: data.id ?? null,
        p_title: data.title,
        p_description: data.description,
        p_meeting_url: data.meetingUrl,
        p_recording_url: data.recordingUrl,
        p_starts_at: data.startsAt,
        p_duration_minutes: data.durationMinutes,
        p_is_published: data.isPublished,
        p_group_ids: data.groupIds,
        p_student_ids: data.studentIds,
      },
    );
    if (error) throw error;
    if (data.isPublished) {
      const { data: saved, error: savedError } = await supabaseAdmin
        .from("course_meetings")
        .select("updated_at")
        .eq("id", meetingId as string)
        .single();
      if (savedError) throw savedError;
      await notifyUsers(await meetingRecipientIds(meetingId as string), {
        type: "meeting_changed",
        title: data.id ? "Групповая встреча обновлена" : "Добавлена групповая встреча",
        body: `${data.title}${data.startsAt ? ` · ${data.startsAt}` : ""}`,
        eventKey: `group-meeting:${meetingId}:${saved.updated_at}`,
        targetId: meetingId as string,
        targetType: "meeting",
      });
    }
    return { id: meetingId as string };
  });

export const archiveAdminMeeting = createServerFn({ method: "POST" })
  .inputValidator((data) => access.extend({ id: uuid }).parse(data))
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const { error } = await (supabaseAdmin as any).rpc("admin_archive_course_meeting", {
      p_actor_id: actorId,
      p_meeting_id: data.id,
    });
    if (error) throw error;
    return { ok: true };
  });

export const cancelAdminMeeting = createServerFn({ method: "POST" })
  .inputValidator((data) => access.extend({ id: uuid }).parse(data))
  .handler(async ({ data }) => {
    await assertAdmin(data.accessToken);
    const recipients = await meetingRecipientIds(data.id);
    const { data: meeting, error: meetingError } = await supabaseAdmin
      .from("course_meetings")
      .select("title")
      .eq("id", data.id)
      .single();
    if (meetingError) throw meetingError;
    const { error } = await supabaseAdmin
      .from("course_meetings")
      .update({ status: "cancelled", is_published: false } as any)
      .eq("id", data.id);
    if (error) throw error;
    await notifyUsers(recipients, {
      type: "meeting_cancelled",
      title: "Групповая встреча отменена",
      body: meeting.title,
      eventKey: `group-meeting:${data.id}:cancelled:${Date.now()}`,
      targetId: data.id,
      targetType: "meeting",
    });
    return { ok: true };
  });

export const createAdminConsultationSlots = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    access
      .extend({
        slots: z
          .array(z.object({ startsAt: z.string().datetime(), endsAt: z.string().datetime() }))
          .min(1)
          .max(500),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const items = data.slots.map((slot) => ({
      starts_at: slot.startsAt,
      ends_at: slot.endsAt,
      created_by: actorId,
    }));
    for (const slot of items) {
      const start = Date.parse(slot.starts_at);
      const end = Date.parse(slot.ends_at);
      const duration = (end - start) / 60000;
      if (start <= Date.now() || duration < 15 || duration > 240)
        throw new Error("Слоты должны быть будущими и длиться от 15 минут до 4 часов");
    }
    const sorted = [...items].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    for (let index = 1; index < sorted.length; index += 1) {
      if (Date.parse(sorted[index].starts_at) < Date.parse(sorted[index - 1].ends_at))
        throw new Error("В выбранном расписании есть пересекающиеся слоты");
    }
    const { data: slots, error } = await (supabaseAdmin as any)
      .from("consultation_slots")
      .insert(items)
      .select("id");
    if (error?.code === "23P01" || error?.code === "23505")
      throw new Error("Слоты пересекаются с уже созданным расписанием");
    if (error) throw error;
    return { count: slots?.length ?? 0 };
  });

export const setAdminConsultationSlot = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    access
      .extend({
        id: uuid,
        startsAt: z.string().datetime(),
        endsAt: z.string().datetime(),
        isClosed: z.boolean(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const { error } = await (supabaseAdmin as any).rpc("admin_set_consultation_slot", {
      p_actor_id: actorId,
      p_slot_id: data.id,
      p_starts_at: data.startsAt,
      p_ends_at: data.endsAt,
      p_is_closed: data.isClosed,
    });
    if (error?.code === "23P01") throw new Error("Слот пересекается с другим временем");
    if (error) throw error;
    return { ok: true };
  });

export const updateAdminConsultationSettings = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    access
      .extend({
        consultationsPerCourse: z.number().int().min(0).max(20),
        durationMinutes: z.number().int().min(15).max(240),
        cancellationNoticeHours: z.number().int().min(0).max(720),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    await assertAdmin(data.accessToken);
    const { error } = await (supabaseAdmin as any)
      .from("consultation_settings")
      .update({
        consultations_per_course: data.consultationsPerCourse,
        duration_minutes: data.durationMinutes,
        cancellation_notice_hours: data.cancellationNoticeHours,
      })
      .eq("id", true);
    if (error) throw error;
    return { ok: true };
  });

export const bookStudentConsultation = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    access.extend({ slotId: uuid, topic: z.string().trim().max(500).default("") }).parse(data),
  )
  .handler(async ({ data }) => {
    const studentId = await getUserIdForAccessToken(data.accessToken);
    const { data: consultationId, error } = await studentSupabase(data.accessToken).rpc(
      "book_consultation_slot",
      { p_slot_id: data.slotId, p_topic: data.topic },
    );
    if (error?.code === "23505" || error?.code === "P0001") {
      if (
        String(error.message).includes("забронировано") ||
        String(error.message).includes("недоступно")
      )
        throw new Error("Это время уже забронировано. Пожалуйста, выберите другое");
    }
    if (error) throw error;
    const admins = await adminIds();
    await notifyUsers(admins, {
      type: "meeting_booked",
      title: "Новая консультация",
      body: "Студент записался на индивидуальную консультацию.",
      eventKey: `consultation:${consultationId}:booked`,
      targetId: consultationId,
    });
    await notifyUsers([studentId], {
      type: "meeting_booked",
      title: "Консультация забронирована",
      body: "Запись появится в разделе встреч с наставником.",
      eventKey: `consultation:${consultationId}:student-booked`,
      targetId: consultationId,
    });
    return { id: consultationId as string };
  });

export const cancelStudentConsultation = createServerFn({ method: "POST" })
  .inputValidator((data) => access.extend({ consultationId: uuid }).parse(data))
  .handler(async ({ data }) => {
    const studentId = await getUserIdForAccessToken(data.accessToken);
    const { error } = await studentSupabase(data.accessToken).rpc("cancel_consultation", {
      p_consultation_id: data.consultationId,
    });
    if (error) throw error;
    await notifyUsers(await adminIds(), {
      type: "meeting_cancelled",
      title: "Консультация отменена",
      body: "Студент отменил индивидуальную консультацию.",
      eventKey: `consultation:${data.consultationId}:student-cancel`,
      targetId: data.consultationId,
    });
    await notifyUsers([studentId], {
      type: "meeting_cancelled",
      title: "Консультация отменена",
      body: "Лимит консультаций возвращён на баланс.",
      eventKey: `consultation:${data.consultationId}:student-cancelled`,
      targetId: data.consultationId,
    });
    return { ok: true };
  });

export const rescheduleStudentConsultation = createServerFn({ method: "POST" })
  .inputValidator((data) => access.extend({ consultationId: uuid, newSlotId: uuid }).parse(data))
  .handler(async ({ data }) => {
    const studentId = await getUserIdForAccessToken(data.accessToken);
    const { error } = await studentSupabase(data.accessToken).rpc("reschedule_consultation", {
      p_consultation_id: data.consultationId,
      p_new_slot_id: data.newSlotId,
    });
    if (error) throw error;
    await notifyUsers(await adminIds(), {
      type: "meeting_changed",
      title: "Консультация перенесена",
      body: "Студент выбрал новое время.",
      eventKey: `consultation:${data.consultationId}:student-rescheduled`,
      targetId: data.consultationId,
    });
    await notifyUsers([studentId], {
      type: "meeting_changed",
      title: "Консультация перенесена",
      body: "Время записи обновлено.",
      eventKey: `consultation:${data.consultationId}:student-rescheduled-confirm`,
      targetId: data.consultationId,
    });
    return { ok: true };
  });

export const adminBookConsultation = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    access
      .extend({ studentId: uuid, slotId: uuid, topic: z.string().trim().max(500).default("") })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const { data: id, error } = await (supabaseAdmin as any).rpc("admin_book_consultation_slot", {
      p_actor_id: actorId,
      p_student_id: data.studentId,
      p_slot_id: data.slotId,
      p_topic: data.topic,
    });
    if (error) throw error;
    await notifyUsers([data.studentId], {
      type: "meeting_booked",
      title: "Наставник назначил консультацию",
      body: "Откройте раздел встреч с наставником, чтобы посмотреть детали.",
      eventKey: `consultation:${id}:admin-booked`,
      targetId: id,
    });
    return { id: id as string };
  });

export const updateAdminConsultation = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    access
      .extend({
        consultationId: uuid,
        status: z.enum(["booked", "completed", "cancelled", "no_show"]),
        slotId: uuid.nullable(),
        meetingUrl: httpsUrl.default(""),
        chargeNoShow: z.boolean().default(false),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const actorId = await assertAdmin(data.accessToken);
    const { data: before, error: beforeError } = await (supabaseAdmin as any)
      .from("individual_consultations")
      .select("student_id,meeting_url")
      .eq("id", data.consultationId)
      .single();
    if (beforeError) throw beforeError;
    const { error } = await (supabaseAdmin as any).rpc("admin_update_consultation", {
      p_actor_id: actorId,
      p_consultation_id: data.consultationId,
      p_status: data.status,
      p_slot_id: data.slotId,
      p_meeting_url: data.meetingUrl,
      p_charge_no_show: data.chargeNoShow,
    });
    if (error) throw error;
    const eventType =
      data.status === "cancelled"
        ? "meeting_cancelled"
        : data.status === "booked"
          ? "meeting_changed"
          : null;
    if (eventType)
      await notifyUsers([before.student_id], {
        type: eventType,
        title:
          data.status === "cancelled"
            ? "Консультация отменена наставником"
            : "Детали консультации обновлены",
        body:
          data.status === "cancelled"
            ? "Консультация отменена. Она не будет списана с лимита."
            : "Проверьте новое время консультации в личном кабинете.",
        eventKey: `consultation:${data.consultationId}:admin:${data.status}:${Date.now()}`,
        targetId: data.consultationId,
      });
    if (!before.meeting_url && data.meetingUrl)
      await notifyUsers([before.student_id], {
        type: "meeting_link_added",
        title: "Добавлена ссылка на встречу",
        body: "Откройте консультацию в личном кабинете, чтобы подключиться.",
        eventKey: `consultation:${data.consultationId}:link:${data.meetingUrl}`,
        targetId: data.consultationId,
      });
    return { ok: true };
  });
