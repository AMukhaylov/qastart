import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { buildCourseAnalytics } from "@/lib/course-analytics";
import { filterAnalyticsStudents, getAnalyticsPaymentStatus } from "@/lib/analytics-filters";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getRolesForAccessToken } from "./admin-auth.server";

const input = z.object({
  accessToken: z.string().min(20),
  filters: z
    .object({
      groupId: z.string().nullable().optional(),
      paymentStatus: z.enum(["all", "paid", "pending", "free", "unpaid"]).optional(),
      includeArchived: z.boolean().optional(),
      registrationPeriod: z.enum(["all", "30", "90", "365"]).optional(),
    })
    .optional(),
});
const ANALYTICS_PAGE_SIZE = 1000;
const EXCLUDED_ANALYTICS_LOGINS = new Set(["qastart_3937"]);

async function fetchAllPages<T>(
  fetchPage: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += ANALYTICS_PAGE_SIZE) {
    const { data, error } = await fetchPage(from, from + ANALYTICS_PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < ANALYTICS_PAGE_SIZE) return rows;
  }
}

export const getAdminCourseAnalytics = createServerFn({ method: "POST" })
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }) => {
    const roles = await getRolesForAccessToken(data.accessToken);
    if (!roles.includes("admin")) throw new Error("Недостаточно прав");
    const filters = data.filters ?? {};

    const [roleRows, adminRows, profiles, { data: lessons, error: lessonError }] =
      await Promise.all([
        fetchAllPages((from, to) =>
          supabaseAdmin
            .from("user_roles")
            .select("user_id")
            .eq("role", "student")
            .order("user_id")
            .range(from, to),
        ),
        fetchAllPages((from, to) =>
          supabaseAdmin
            .from("user_roles")
            .select("user_id")
            .eq("role", "admin")
            .order("user_id")
            .range(from, to),
        ),
        fetchAllPages((from, to) =>
          supabaseAdmin
            .from("profiles")
            .select("id,full_name,login,created_at,course_start_at,archived_at")
            .order("id")
            .range(from, to),
        ),
        supabaseAdmin.from("lessons").select("id,day_number,title,homework_md").order("day_number"),
      ]);
    if (lessonError) throw lessonError;

    const [
      groupsResult,
      membershipsResult,
      ordersResult,
      enrollmentsResult,
      paymentRequestsResult,
    ] = await Promise.all([
      supabaseAdmin.from("student_groups").select("id,name,archived_at").order("name"),
      supabaseAdmin.from("group_students").select("group_id,student_id"),
      supabaseAdmin
        .from("course_orders")
        .select("id,user_id,status,total_kopecks,paid_at,admin_recorded,access_revoked_at")
        .eq("status", "paid"),
      supabaseAdmin.from("course_enrollments").select("user_id,kind,status,order_id,group_id"),
      supabaseAdmin
        .from("course_payment_requests")
        .select("user_id,status,created_at")
        .eq("status", "awaiting_confirmation")
        .order("created_at", { ascending: false }),
    ]);
    for (const result of [
      groupsResult,
      membershipsResult,
      ordersResult,
      enrollmentsResult,
      paymentRequestsResult,
    ]) {
      if (result.error) throw result.error;
    }
    const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile] as const));
    const groups = groupsResult.data ?? [];
    const groupById = new Map(groups.map((group) => [group.id, group] as const));
    const groupByStudent = new Map<string, (typeof groups)[number] | undefined>();
    for (const member of membershipsResult.data ?? []) {
      if (!groupByStudent.has(member.student_id))
        groupByStudent.set(member.student_id, groupById.get(member.group_id));
    }
    const enrollmentByStudent = new Map(
      (enrollmentsResult.data ?? []).map((row) => [row.user_id, row] as const),
    );
    type ActiveOrder = NonNullable<typeof ordersResult.data>[number];
    const paidOrdersByStudent = new Map<string, ActiveOrder[]>();
    for (const order of ordersResult.data ?? []) {
      if (!order.user_id) continue;
      const current = paidOrdersByStudent.get(order.user_id) ?? [];
      current.push(order);
      paidOrdersByStudent.set(order.user_id, current);
    }
    const pendingPaymentStudents = new Set(
      (paymentRequestsResult.data ?? []).map((row) => row.user_id),
    );
    const adminIds = new Set((adminRows ?? []).map((row) => row.user_id));
    // Admin accounts may also carry a legacy student role and test progress.
    // The explicitly excluded test login must not affect cohort rates or totals.
    const studentIds = [...new Set((roleRows ?? []).map((row) => row.user_id))].filter(
      (id) => !adminIds.has(id) && !EXCLUDED_ANALYTICS_LOGINS.has(profileById.get(id)?.login ?? ""),
    );
    const unfilteredStudents = studentIds.map((id) => {
      const profile = profileById.get(id);
      const enrollment = enrollmentByStudent.get(id);
      const group = enrollment?.group_id
        ? groupById.get(enrollment.group_id)
        : groupByStudent.get(id);
      const activePaidOrder = (paidOrdersByStudent.get(id) ?? []).find(
        (order) =>
          !order.access_revoked_at && (order.id === enrollment?.order_id || order.admin_recorded),
      );
      const paymentStatus = getAnalyticsPaymentStatus({
        hasPaidOrder: Boolean(activePaidOrder),
        hasPendingRequest: pendingPaymentStudents.has(id),
        enrollment,
      });
      return {
        id,
        full_name: profile?.full_name ?? null,
        login: profile?.login ?? "",
        created_at: profile?.created_at ?? null,
        course_start_at: profile?.course_start_at ?? null,
        group_id: group?.id ?? null,
        group_name: group?.name ?? null,
        archived_at: profile?.archived_at ?? null,
        payment_status: paymentStatus,
      };
    });
    const archivedGroupIds = new Set<string>(
      groups.filter((group) => group.archived_at).map((group) => group.id),
    );
    const students = filterAnalyticsStudents(unfilteredStudents, archivedGroupIds, filters);
    const filteredStudentIds = students.map((student) => student.id);
    if (filteredStudentIds.length === 0) {
      return {
        ...buildCourseAnalytics({
          students,
          lessons: lessons ?? [],
          progress: [],
          blockProgress: [],
          submissions: [],
          homeworkMessages: [],
          homeworkBlocks: [],
          sqlAttempts: [],
          quizAttempts: [],
          lessonQuestionAnswers: [],
        }),
        feedbackQuestionsByLesson: {},
        feedbackResponses: [],
        feedbackSkips: [],
        analyticsFilters: {
          groups: groups
            .filter((group) => filters.includeArchived || !group.archived_at)
            .map((group) => ({ id: group.id, name: group.name })),
        },
      };
    }

    const [
      progress,
      blockProgress,
      submissions,
      { data: homeworkBlocks, error: homeworkBlockError },
      sqlAttempts,
      quizAttempts,
      lessonQuestionAnswers,
      { data: questionSettings, error: questionSettingsError },
      { data: questionTemplate, error: questionTemplateError },
      feedbackResponses,
    ] = await Promise.all([
      fetchAllPages((from, to) =>
        supabaseAdmin
          .from("lesson_progress")
          .select("user_id,lesson_id,completed,completed_at,created_at")
          .in("user_id", filteredStudentIds)
          .order("user_id")
          .order("lesson_id")
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabaseAdmin
          .from("lesson_block_progress")
          .select("user_id,lesson_id,completed_at,block_id")
          .in("user_id", filteredStudentIds)
          .order("user_id")
          .order("block_id")
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabaseAdmin
          .from("homework_submissions")
          .select("id,user_id,lesson_id,status,created_at,reviewed_at")
          .in("user_id", filteredStudentIds)
          .order("user_id")
          .order("lesson_id")
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
      supabaseAdmin
        .from("lesson_blocks")
        .select("id,lesson_id,content")
        .eq("block_type", "homework"),
      fetchAllPages((from, to) =>
        supabaseAdmin
          .from("sql_sandbox_attempts")
          .select("user_id,block_id,lesson_id,task_id,passed,passed_at,created_at")
          .in("user_id", filteredStudentIds)
          .order("user_id")
          .order("block_id")
          .order("task_id")
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabaseAdmin
          .from("quiz_attempts")
          .select(
            "user_id,question_order,answers,percentage,passed,timed_out,disqualified,started_at,finished_at",
          )
          .in("user_id", filteredStudentIds)
          .order("user_id")
          .order("started_at")
          .order("id")
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabaseAdmin
          .from("lesson_question_answers")
          .select(
            "user_id,lesson_id,block_id,answered_at,question_text,options,selected_indexes,correct_indexes,is_correct",
          )
          .in("user_id", filteredStudentIds)
          .order("lesson_id")
          .order("block_id")
          .order("user_id")
          .range(from, to),
      ),
      supabaseAdmin
        .from("lesson_feedback_settings")
        .select("lesson_id,use_common_template,questions"),
      supabaseAdmin.from("lesson_feedback_templates").select("questions").eq("id", true).single(),
      fetchAllPages((from, to) =>
        supabaseAdmin
          .from("lesson_feedback")
          .select("user_id,lesson_id,answers,rating,difficulty,comment,created_at,updated_at")
          .in("user_id", filteredStudentIds)
          .eq("status", "completed")
          .order("lesson_id")
          .order("created_at")
          .range(from, to),
      ),
    ]);
    if (homeworkBlockError) throw homeworkBlockError;
    if (questionSettingsError) throw questionSettingsError;
    if (questionTemplateError) throw questionTemplateError;

    const submissionById = new Map(submissions.map((submission) => [submission.id, submission]));
    const submissionIds = [...submissionById.keys()];
    const homeworkMessages = [];
    for (let offset = 0; offset < submissionIds.length; offset += 200) {
      const ids = submissionIds.slice(offset, offset + 200);
      const rows = await fetchAllPages((from, to) =>
        supabaseAdmin
          .from("homework_messages")
          .select("submission_id,author_role,created_at")
          .in("submission_id", ids)
          .order("submission_id")
          .order("created_at")
          .range(from, to),
      );
      for (const row of rows) {
        const submission = submissionById.get(row.submission_id);
        if (!submission) continue;
        homeworkMessages.push({
          submission_id: row.submission_id,
          user_id: submission.user_id,
          author_role: row.author_role,
          created_at: row.created_at,
        });
      }
    }

    const feedbackSkips = await fetchAllPages((from, to) =>
      supabaseAdmin
        .from("lesson_feedback_skips")
        .select("user_id,lesson_id,created_at")
        .in("user_id", filteredStudentIds)
        .order("user_id")
        .order("lesson_id")
        .range(from, to),
    );

    const feedbackSettingsByLesson = new Map(
      (questionSettings ?? []).map((setting) => [setting.lesson_id, setting]),
    );
    const commonFeedbackQuestions = Array.isArray(questionTemplate?.questions)
      ? questionTemplate.questions
      : [];
    const feedbackQuestionsByLesson = Object.fromEntries(
      (lessons ?? []).map((lesson) => {
        const setting = feedbackSettingsByLesson.get(lesson.id);
        const questions = setting?.use_common_template
          ? commonFeedbackQuestions
          : Array.isArray(setting?.questions)
            ? setting.questions
            : [];
        return [lesson.id, questions];
      }),
    );

    return {
      ...buildCourseAnalytics({
        students,
        lessons: lessons ?? [],
        progress,
        blockProgress: blockProgress.map(({ user_id, lesson_id, completed_at }) => ({
          user_id,
          lesson_id,
          completed_at,
        })),
        submissions,
        homeworkMessages,
        homeworkBlocks: (homeworkBlocks ?? []).map((block) => ({
          id: block.id,
          lesson_id: block.lesson_id,
          content:
            typeof block.content === "object" &&
            block.content !== null &&
            !Array.isArray(block.content)
              ? (block.content as Record<string, unknown>)
              : {},
        })),
        sqlAttempts,
        quizAttempts,
        lessonQuestionAnswers,
      }),
      feedbackQuestionsByLesson,
      feedbackResponses,
      feedbackSkips,
      analyticsFilters: {
        groups: groups
          .filter((group) => filters.includeArchived || !group.archived_at)
          .map((group) => ({ id: group.id, name: group.name })),
      },
    };
  });
