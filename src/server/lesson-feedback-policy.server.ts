import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resolveLessonFeedbackRequirement } from "@/lib/lesson-feedback-validation";
import { getFirstIncompletePrerequisiteDay } from "@/lib/lesson-sequence";

export type StudentFeedbackPolicy = {
  lessonRequired: boolean;
  courseRequired: boolean;
  allowLessonSkip: boolean;
  lessonFormsEnabled: boolean;
};

/** Every student follows the same course-wide feedback policy. */
export async function getStudentFeedbackPolicy(): Promise<StudentFeedbackPolicy> {
  const { data: defaults, error: defaultsError } = await supabaseAdmin
    .from("lesson_feedback_course_settings")
    .select(
      "required_by_default,enabled_by_default,course_feedback_required_by_default,allow_feedback_skip_by_default",
    )
    .eq("id", true)
    .single();
  if (defaultsError) throw defaultsError;
  return {
    lessonRequired: defaults.required_by_default,
    courseRequired: defaults.course_feedback_required_by_default,
    allowLessonSkip: defaults.allow_feedback_skip_by_default,
    lessonFormsEnabled: defaults.enabled_by_default || defaults.required_by_default,
  };
}

export async function isFeedbackRequiredForStudent(userId: string, lessonId: string) {
  const [{ data: local, error: localError }, policy] = await Promise.all([
    supabaseAdmin
      .from("lesson_feedback_settings")
      .select("required_override")
      .eq("lesson_id", lessonId)
      .maybeSingle(),
    getStudentFeedbackPolicy(),
  ]);
  if (localError) throw localError;
  return resolveLessonFeedbackRequirement({
    globalRequired: policy.lessonRequired,
    lessonOverride: local?.required_override,
  });
}

export async function isCourseFeedbackRequiredForStudent(userId: string) {
  return (await getStudentFeedbackPolicy()).courseRequired;
}

export async function getStudentSequenceLock(userId: string, dayNumber: number) {
  if (dayNumber < 13) return null;
  const { data: previousLessons, error: lessonError } = await supabaseAdmin
    .from("lessons")
    .select("id,day_number")
    .lt("day_number", dayNumber)
    .lt("day_number", 14)
    .order("day_number");
  if (lessonError) throw lessonError;
  if (!previousLessons?.length) return null;
  const lessonIds = previousLessons.map((lesson) => lesson.id);
  const { data: progressRows, error: progressError } = await supabaseAdmin
    .from("lesson_progress")
    .select("lesson_id")
    .eq("user_id", userId)
    .eq("completed", true)
    .in("lesson_id", lessonIds);
  if (progressError) throw progressError;
  const completedIds = new Set((progressRows ?? []).map((row) => row.lesson_id));
  const previousLessonDay = getFirstIncompletePrerequisiteDay(
    dayNumber,
    previousLessons,
    completedIds,
  );
  return previousLessonDay === null ? null : { previousLessonDay };
}
