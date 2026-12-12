import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  Download,
  GripVertical,
  Loader2,
  MessageSquareText,
  Plus,
  RotateCw,
  Save,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import { toast } from "sonner";
import { calculateFeedbackMetrics } from "@/lib/admin-feedback-analytics";
import {
  getAdminFeedbackData,
  saveAdminFeedbackGroupSettings,
  saveAdminFeedbackSettings,
  type FeedbackQuestion,
} from "@/server/lesson-feedback.functions";
import {
  saveAdminCourseFeedbackQuestions,
  type CourseFeedbackQuestion,
} from "@/server/course-feedback.functions";

export const Route = createFileRoute("/admin/feedback")({ component: AdminFeedback });

type FeedbackItem = {
  id: string;
  user_id: string;
  lesson_id: string;
  answers: Record<string, unknown>;
  rating: number;
  difficulty: string;
  comment: string | null;
  created_at: string;
};
type LessonItem = { id: string; day_number: number; title: string };
type ProfileItem = { id: string; full_name: string | null; login: string | null };
type GroupStudent = { group_id: string; student_id: string };
type FeedbackGroup = {
  id: string;
  name: string;
  archived_at: string | null;
  allow_feedback_skip: boolean;
  lesson_feedback_required: boolean;
  course_feedback_required: boolean;
};
type CourseFeedbackItem = {
  id: string;
  user_id: string;
  answers: Record<string, unknown>;
  created_at: string;
};
type BuilderQuestion = FeedbackQuestion | CourseFeedbackQuestion;
type ReviewKind = "lesson" | "course";
type ReviewRow = {
  id: string;
  user_id: string;
  kind: ReviewKind;
  lesson_id: string | null;
  answers: Record<string, unknown>;
  rating: number | null;
  difficulty: string | null;
  comment: string | null;
  created_at: string;
};
type ReviewSort = "date" | "student" | "lesson" | "rating" | "difficulty";
const difficultyLabels: Record<string, string> = {
  too_easy: "Слишком легко",
  normal: "Нормально",
  hard: "Сложно",
  too_hard: "Слишком сложно",
};
const emptyQuestions: FeedbackQuestion[] = [];

function AdminFeedback() {
  const { session, isAdmin } = useAuth();
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [profiles, setProfiles] = useState<ProfileItem[]>([]);
  const [studentCount, setStudentCount] = useState(0);
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [groupStudents, setGroupStudents] = useState<GroupStudent[]>([]);
  const [groups, setGroups] = useState<FeedbackGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [groupDraft, setGroupDraft] = useState<Pick<
    FeedbackGroup,
    "lesson_feedback_required" | "allow_feedback_skip" | "course_feedback_required"
  > | null>(null);
  const [courseFeedback, setCourseFeedback] = useState<CourseFeedbackItem[]>([]);
  const [savingGroupId, setSavingGroupId] = useState<string | null>(null);
  const [feedbackSettings, setFeedbackSettings] = useState<
    {
      lesson_id: string;
      required_override: boolean | null;
      use_common_template: boolean;
      questions: FeedbackQuestion[];
    }[]
  >([]);
  const [commonTemplate, setCommonTemplate] = useState<FeedbackQuestion[]>([]);
  const [courseQuestions, setCourseQuestions] = useState<CourseFeedbackQuestion[]>([]);
  const [courseQuestionsSaved, setCourseQuestionsSaved] = useState<CourseFeedbackQuestion[]>([]);
  const [useCommonTemplate, setUseCommonTemplate] = useState(true);
  const [lessonId, setLessonId] = useState("");
  const [globalRequired, setGlobalRequired] = useState(false);
  const [override, setOverride] = useState<"inherit" | "on" | "off">("inherit");
  const [questions, setQuestions] = useState<FeedbackQuestion[]>(emptyQuestions);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingCourseQuestions, setSavingCourseQuestions] = useState(false);
  const [studentFilter, setStudentFilter] = useState("");
  const [feedbackLessonFilter, setFeedbackLessonFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [reviewGroupFilter, setReviewGroupFilter] = useState("");
  const [reviewTypeFilter, setReviewTypeFilter] = useState<"all" | ReviewKind>("all");
  const [reviewSort, setReviewSort] = useState<ReviewSort>("date");
  const [reviewSortAscending, setReviewSortAscending] = useState(false);
  const [activeTab, setActiveTab] = useState("reviews");
  const [surveyMode, setSurveyMode] = useState<ReviewKind>("lesson");
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, string | number>>({});
  const [draggedQuestionIndex, setDraggedQuestionIndex] = useState<number | null>(null);
  const [lessonSort, setLessonSort] = useState<"day" | "count" | "average" | "hardShare">("day");
  const [lessonSortAscending, setLessonSortAscending] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedReviewKey, setSelectedReviewKey] = useState<string | null>(null);
  const hasUnsavedChangesRef = useRef(false);

  const load = useCallback(
    async (quiet = false) => {
      if (!isAdmin || !session?.access_token) return;
      if (!quiet) {
        setLoading(true);
        setLoadError(false);
      }
      try {
        const data = await getAdminFeedbackData({ data: { accessToken: session.access_token } });
        if (quiet && hasUnsavedChangesRef.current) return;
        setLessons(data.lessons as LessonItem[]);
        setFeedback(data.feedback as FeedbackItem[]);
        setProfiles(data.profiles as ProfileItem[]);
        setStudentCount(data.studentCount);
        setStudentIds((data.studentIds as string[]) ?? []);
        setGroupStudents((data.groupStudents as GroupStudent[]) ?? []);
        const loadedGroups = data.groups as unknown as FeedbackGroup[];
        setGroups(loadedGroups);
        setSelectedGroupId((current) =>
          loadedGroups.some((group) => group.id === current)
            ? current
            : (loadedGroups.find((group) => !group.archived_at)?.id ?? loadedGroups[0]?.id ?? ""),
        );
        setCourseFeedback(data.courseFeedback as CourseFeedbackItem[]);
        setCourseQuestions(data.courseFeedbackQuestions as CourseFeedbackQuestion[]);
        setCourseQuestionsSaved(data.courseFeedbackQuestions as CourseFeedbackQuestion[]);
        setFeedbackSettings(data.settings as typeof feedbackSettings);
        setCommonTemplate(data.commonTemplate as FeedbackQuestion[]);
        setGlobalRequired(Boolean(data.courseSettings?.required_by_default));
        const firstLesson = (data.lessons as LessonItem[])[0];
        if (firstLesson) setLessonId(firstLesson.id);
      } catch (error) {
        if (!quiet) {
          setLoadError(true);
          toast.error(
            error instanceof Error ? error.message : "Не удалось загрузить обратную связь",
          );
        }
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [isAdmin, session?.access_token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!lessonId) return;
    const lessonSetting = feedbackSettings.find((item) => item.lesson_id === lessonId);
    setOverride(
      lessonSetting?.required_override === null || lessonSetting?.required_override === undefined
        ? "inherit"
        : lessonSetting.required_override
          ? "on"
          : "off",
    );
    const usesCommon = lessonSetting?.use_common_template ?? true;
    setUseCommonTemplate(usesCommon);
    setQuestions(usesCommon ? commonTemplate : (lessonSetting?.questions ?? emptyQuestions));
  }, [lessonId, feedbackSettings, commonTemplate]);

  useEffect(() => {
    const group = groups.find((item) => item.id === selectedGroupId);
    setGroupDraft(
      group
        ? {
            lesson_feedback_required: group.lesson_feedback_required,
            allow_feedback_skip: group.allow_feedback_skip,
            course_feedback_required: group.course_feedback_required,
          }
        : null,
    );
  }, [selectedGroupId, groups]);

  const profileById = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles],
  );
  const savedLessonSetting = feedbackSettings.find((item) => item.lesson_id === lessonId);
  const savedLessonQuestions =
    savedLessonSetting?.use_common_template === false
      ? (savedLessonSetting.questions ?? [])
      : commonTemplate;
  const lessonEditorDirty =
    Boolean(lessonId) &&
    JSON.stringify({ useCommonTemplate, override, questions }) !==
      JSON.stringify({
        useCommonTemplate: savedLessonSetting?.use_common_template ?? true,
        override:
          savedLessonSetting?.required_override == null
            ? "inherit"
            : savedLessonSetting.required_override
              ? "on"
              : "off",
        questions: savedLessonQuestions,
      });
  const courseEditorDirty =
    JSON.stringify(courseQuestions) !== JSON.stringify(courseQuestionsSaved);
  const selectedGroup = groups.find((group) => group.id === selectedGroupId) ?? null;
  const groupEditorDirty = Boolean(
    selectedGroup &&
    groupDraft &&
    JSON.stringify(groupDraft) !==
      JSON.stringify({
        lesson_feedback_required: selectedGroup.lesson_feedback_required,
        allow_feedback_skip: selectedGroup.allow_feedback_skip,
        course_feedback_required: selectedGroup.course_feedback_required,
      }),
  );
  const hasUnsavedChanges = lessonEditorDirty || courseEditorDirty || groupEditorDirty;
  useAutoRefresh(() => load(true), {
    enabled:
      isAdmin &&
      !loading &&
      !hasUnsavedChanges &&
      !saving &&
      !savingCourseQuestions &&
      !savingGroupId,
  });

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    hasUnsavedChangesRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  const studentGroupsById = useMemo(() => {
    const result = new Map<string, Set<string>>();
    for (const membership of groupStudents) {
      const users = result.get(membership.group_id) ?? new Set<string>();
      users.add(membership.student_id);
      result.set(membership.group_id, users);
    }
    return result;
  }, [groupStudents]);
  const studentGroupIds = useMemo(() => {
    const result = new Map<string, string[]>();
    for (const membership of groupStudents) {
      const ids = result.get(membership.student_id) ?? [];
      ids.push(membership.group_id);
      result.set(membership.student_id, ids);
    }
    return result;
  }, [groupStudents]);
  const courseRatingQuestion = courseQuestionsSaved.find((question) => question.type === "rating");
  const allReviews = useMemo<ReviewRow[]>(
    () => [
      ...feedback.map((item) => ({
        id: item.id,
        user_id: item.user_id,
        kind: "lesson" as const,
        lesson_id: item.lesson_id,
        answers: item.answers ?? {},
        rating: item.rating,
        difficulty: item.difficulty,
        comment: item.comment,
        created_at: item.created_at,
      })),
      ...courseFeedback.map((item) => {
        const ratingAnswer = courseRatingQuestion ? item.answers?.[courseRatingQuestion.id] : null;
        return {
          id: item.id,
          user_id: item.user_id,
          kind: "course" as const,
          lesson_id: null,
          answers: item.answers ?? {},
          rating: typeof ratingAnswer === "number" ? ratingAnswer : null,
          difficulty: null,
          comment: null,
          created_at: item.created_at,
        };
      }),
    ],
    [feedback, courseFeedback, courseRatingQuestion],
  );
  const filteredReviews = useMemo(
    () =>
      allReviews
        .filter((item) => {
          if (reviewTypeFilter !== "all" && item.kind !== reviewTypeFilter) return false;
          if (feedbackLessonFilter && item.lesson_id !== feedbackLessonFilter) return false;
          if (reviewGroupFilter) {
            if (!studentGroupsById.get(reviewGroupFilter)?.has(item.user_id)) return false;
          }
          const profile = profileById.get(item.user_id);
          const studentName =
            `${profile?.full_name ?? "Студент"} ${profile?.login ?? ""}`.toLowerCase();
          if (studentFilter && !studentName.includes(studentFilter.toLowerCase())) return false;
          if (ratingFilter && item.rating !== Number(ratingFilter)) return false;
          if (difficultyFilter && item.difficulty !== difficultyFilter) return false;
          const date = item.created_at.slice(0, 10);
          if (dateFrom && date < dateFrom) return false;
          if (dateTo && date > dateTo) return false;
          return true;
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [
      allReviews,
      reviewTypeFilter,
      feedbackLessonFilter,
      reviewGroupFilter,
      studentGroupsById,
      profileById,
      studentFilter,
      ratingFilter,
      difficultyFilter,
      dateFrom,
      dateTo,
    ],
  );
  const sortedReviews = useMemo(() => {
    const rows = [...filteredReviews];
    const direction = reviewSortAscending ? 1 : -1;
    rows.sort((a, b) => {
      let result = 0;
      if (reviewSort === "date") result = a.created_at.localeCompare(b.created_at);
      if (reviewSort === "student") {
        const nameA =
          profileById.get(a.user_id)?.full_name ?? profileById.get(a.user_id)?.login ?? "";
        const nameB =
          profileById.get(b.user_id)?.full_name ?? profileById.get(b.user_id)?.login ?? "";
        result = nameA.localeCompare(nameB, "ru");
      }
      if (reviewSort === "lesson") {
        const lessonA = lessons.find((lesson) => lesson.id === a.lesson_id)?.day_number ?? 99;
        const lessonB = lessons.find((lesson) => lesson.id === b.lesson_id)?.day_number ?? 99;
        result = lessonA - lessonB;
      }
      if (reviewSort === "rating") result = (a.rating ?? -1) - (b.rating ?? -1);
      if (reviewSort === "difficulty")
        result = (a.difficulty ?? "").localeCompare(b.difficulty ?? "");
      return result * direction;
    });
    return rows;
  }, [filteredReviews, reviewSort, reviewSortAscending, profileById, lessons]);
  const { ratingCount, average, median, distribution, difficultyDistribution, lessonCount } =
    calculateFeedbackMetrics(filteredReviews);
  const lessonReviews = filteredReviews.filter((item) => item.kind === "lesson");
  const feedbackQuestionLabelsByLesson = useMemo(
    () =>
      new Map(
        lessons.map((lesson) => {
          const setting = feedbackSettings.find((item) => item.lesson_id === lesson.id);
          const lessonQuestions =
            setting?.use_common_template === false ? (setting.questions ?? []) : commonTemplate;
          return [
            lesson.id,
            new Map(lessonQuestions.map((question) => [question.id, question.label])),
          ];
        }),
      ),
    [lessons, feedbackSettings, commonTemplate],
  );
  const completionTotals = useMemo(() => {
    const cohortStudentIds = reviewGroupFilter
      ? [...(studentGroupsById.get(reviewGroupFilter) ?? [])]
      : studentIds;
    const eligiblePairs = new Set<string>();
    for (const studentId of cohortStudentIds) {
      const memberships = studentGroupIds.get(studentId) ?? [];
      const selectedMemberships = reviewGroupFilter
        ? memberships.filter((id) => id === reviewGroupFilter)
        : memberships;
      const isInGroup = selectedMemberships.length > 0;
      const cohortRequired = isInGroup
        ? groups.some(
            (group) => selectedMemberships.includes(group.id) && group.lesson_feedback_required,
          )
        : globalRequired;
      for (const lesson of lessons) {
        const overrideValue = feedbackSettings.find(
          (item) => item.lesson_id === lesson.id,
        )?.required_override;
        const required = isInGroup
          ? cohortRequired && overrideValue !== false
          : (overrideValue ?? cohortRequired);
        if (required) eligiblePairs.add(`${studentId}:${lesson.id}`);
      }
    }
    const submittedPairs = new Set(
      feedback
        .filter((item) => eligiblePairs.has(`${item.user_id}:${item.lesson_id}`))
        .map((item) => `${item.user_id}:${item.lesson_id}`),
    );
    return { submitted: submittedPairs.size, required: eligiblePairs.size };
  }, [
    reviewGroupFilter,
    studentGroupsById,
    studentIds,
    studentGroupIds,
    groups,
    lessons,
    feedbackSettings,
    globalRequired,
    feedback,
  ]);
  const courseStats = useMemo(
    () =>
      lessons.map((lesson) => {
        const groupIds = reviewGroupFilter
          ? (studentGroupsById.get(reviewGroupFilter) ?? new Set<string>())
          : null;
        const rows = feedback.filter((item) => {
          if (item.lesson_id !== lesson.id) return false;
          if (groupIds && !groupIds.has(item.user_id)) return false;
          const date = item.created_at.slice(0, 10);
          if (dateFrom && date < dateFrom) return false;
          if (dateTo && date > dateTo) return false;
          return true;
        });
        return {
          lesson,
          count: rows.length,
          average: rows.length
            ? rows.reduce((sum, item) => sum + item.rating, 0) / rows.length
            : null,
          hardShare: rows.length
            ? rows.filter((item) => ["hard", "too_hard"].includes(item.difficulty)).length /
              rows.length
            : null,
        };
      }),
    [lessons, feedback, reviewGroupFilter, studentGroupsById, dateFrom, dateTo],
  );
  const sortedCourseStats = [...courseStats].sort((a, b) => {
    let result = 0;
    if (lessonSort === "day") result = a.lesson.day_number - b.lesson.day_number;
    if (lessonSort === "count") result = a.count - b.count;
    if (lessonSort === "average") result = (a.average ?? -1) - (b.average ?? -1);
    if (lessonSort === "hardShare") result = (a.hardShare ?? -1) - (b.hardShare ?? -1);
    return result * (lessonSortAscending ? 1 : -1);
  });
  const activeQuestions: BuilderQuestion[] = surveyMode === "lesson" ? questions : courseQuestions;
  const selectedQuestionIndex = activeQuestions.findIndex(
    (question) => question.id === selectedQuestionId,
  );
  const selectedQuestion = activeQuestions[selectedQuestionIndex] ?? null;
  const selectedReview =
    sortedReviews.find((review) => `${review.kind}:${review.id}` === selectedReviewKey) ?? null;

  useEffect(() => {
    if (!activeQuestions.some((question) => question.id === selectedQuestionId))
      setSelectedQuestionId(activeQuestions[0]?.id ?? "");
  }, [activeQuestions, selectedQuestionId]);

  function updateQuestion(index: number, changes: Partial<FeedbackQuestion>) {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...changes } : question,
      ),
    );
  }
  function addQuestion() {
    const question: FeedbackQuestion = {
      id: `question_${Date.now()}`,
      type: "textarea",
      label: "Новый вопрос",
      required: true,
    };
    setQuestions((current) => [...current, question]);
    setSelectedQuestionId(question.id);
  }
  function moveQuestion(index: number, direction: number) {
    setQuestions((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }
  function updateCourseQuestion(index: number, changes: Partial<CourseFeedbackQuestion>) {
    setCourseQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...changes } : question,
      ),
    );
  }
  function addCourseQuestion() {
    const question: CourseFeedbackQuestion = {
      id: `course_question_${Date.now()}`,
      type: "textarea",
      label: "Новый вопрос об итогах курса",
      required: true,
    };
    setCourseQuestions((current) => [...current, question]);
    setSelectedQuestionId(question.id);
  }
  function moveCourseQuestion(index: number, direction: number) {
    setCourseQuestions((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }
  function moveQuestionTo(from: number, to: number) {
    if (to < 0 || to >= activeQuestions.length || from === to) return;
    const reorder = <T,>(current: T[]) => {
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved!);
      return next;
    };
    if (surveyMode === "lesson") setQuestions(reorder);
    else setCourseQuestions(reorder);
  }
  function updateActiveQuestion(index: number, changes: Partial<BuilderQuestion>) {
    if (surveyMode === "lesson") updateQuestion(index, changes as Partial<FeedbackQuestion>);
    else updateCourseQuestion(index, changes as Partial<CourseFeedbackQuestion>);
  }
  function addActiveQuestion() {
    if (surveyMode === "lesson") addQuestion();
    else addCourseQuestion();
  }
  function discardSurveyDraft() {
    setQuestions(savedLessonQuestions);
    setOverride(
      savedLessonSetting?.required_override == null
        ? "inherit"
        : savedLessonSetting.required_override
          ? "on"
          : "off",
    );
    setUseCommonTemplate(savedLessonSetting?.use_common_template ?? true);
    setCourseQuestions(courseQuestionsSaved);
  }
  function confirmDiscardChanges(message = "Есть несохранённые изменения. Отменить их?") {
    if (!hasUnsavedChanges) return true;
    if (!window.confirm(message)) return false;
    discardSurveyDraft();
    if (selectedGroup) {
      setGroupDraft({
        lesson_feedback_required: selectedGroup.lesson_feedback_required,
        allow_feedback_skip: selectedGroup.allow_feedback_skip,
        course_feedback_required: selectedGroup.course_feedback_required,
      });
    }
    return true;
  }
  function changeMainTab(nextTab: string) {
    if (!confirmDiscardChanges()) return;
    setActiveTab(nextTab);
  }
  function changeSurveyMode(nextMode: ReviewKind) {
    const dirty = surveyMode === "lesson" ? lessonEditorDirty : courseEditorDirty;
    if (dirty && !window.confirm("В опросе есть несохранённые изменения. Отменить их?")) return;
    if (dirty) discardSurveyDraft();
    setSurveyMode(nextMode);
  }
  function changeLesson(nextLessonId: string) {
    if (lessonEditorDirty && !window.confirm("В опросе есть несохранённые изменения. Отменить их?"))
      return;
    if (lessonEditorDirty) setQuestions(savedLessonQuestions);
    setLessonId(nextLessonId);
  }
  function changeSelectedGroup(nextGroupId: string) {
    if (
      groupEditorDirty &&
      !window.confirm("В настройках потока есть несохранённые изменения. Отменить их?")
    )
      return;
    if (groupEditorDirty && selectedGroup)
      setGroupDraft({
        lesson_feedback_required: selectedGroup.lesson_feedback_required,
        allow_feedback_skip: selectedGroup.allow_feedback_skip,
        course_feedback_required: selectedGroup.course_feedback_required,
      });
    setSelectedGroupId(nextGroupId);
  }
  function openSurveyForLesson(id: string) {
    if (!confirmDiscardChanges()) return;
    setFeedbackLessonFilter(id);
    setReviewTypeFilter("lesson");
    setActiveTab("reviews");
  }
  async function save() {
    if (!session?.access_token || !lessonId) return;
    if (!validateQuestionSet(questions, false)) return;
    if (useCommonTemplate && lessonEditorDirty) {
      const appliedTo = lessons
        .filter((lesson) => {
          const setting = feedbackSettings.find((item) => item.lesson_id === lesson.id);
          return lesson.id === lessonId || setting?.use_common_template !== false;
        })
        .map((lesson) => `День ${lesson.day_number}`)
        .join(", ");
      if (
        !window.confirm(
          `Вы редактируете общий шаблон. Сохранение обновит вопросы для уроков: ${appliedTo || "всех уроков с общим шаблоном"}. Продолжить?`,
        )
      )
        return;
    }
    setSaving(true);
    try {
      await saveAdminFeedbackSettings({
        data: {
          accessToken: session.access_token,
          lessonId,
          requiredOverride: override === "inherit" ? null : override === "on",
          useCommonTemplate,
          questions,
        },
      });
      setFeedbackSettings((current) => {
        const next = current.filter((setting) => setting.lesson_id !== lessonId);
        return [
          ...next,
          {
            lesson_id: lessonId,
            required_override: override === "inherit" ? null : override === "on",
            use_common_template: useCommonTemplate,
            questions,
          },
        ];
      });
      if (useCommonTemplate) {
        setCommonTemplate(questions);
        setFeedbackSettings((current) =>
          current.map((setting) =>
            setting.use_common_template === false
              ? setting
              : { ...setting, use_common_template: true, questions },
          ),
        );
      }
      toast.success("Настройки опроса сохранены");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить настройки");
    } finally {
      setSaving(false);
    }
  }
  async function saveGroupSettings() {
    if (!session?.access_token || !selectedGroup || !groupDraft || savingGroupId) return;
    setSavingGroupId(selectedGroup.id);
    try {
      await saveAdminFeedbackGroupSettings({
        data: {
          accessToken: session.access_token,
          groupId: selectedGroup.id,
          lessonRequired: groupDraft.lesson_feedback_required,
          allowSkip: groupDraft.allow_feedback_skip,
          courseRequired: groupDraft.course_feedback_required,
        },
      });
      setGroups((current) =>
        current.map((group) =>
          group.id === selectedGroup.id ? { ...group, ...groupDraft } : group,
        ),
      );
      toast.success(`Настройки потока «${selectedGroup.name}» сохранены`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить настройки потока");
    } finally {
      setSavingGroupId(null);
    }
  }
  async function saveCourseQuestions() {
    if (!session?.access_token || savingCourseQuestions) return;
    if (!validateQuestionSet(courseQuestions, true)) return;
    setSavingCourseQuestions(true);
    try {
      await saveAdminCourseFeedbackQuestions({
        data: { accessToken: session.access_token, questions: courseQuestions },
      });
      setCourseQuestionsSaved(courseQuestions);
      toast.success("Итоговый опрос сохранён");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить итоговый опрос");
    } finally {
      setSavingCourseQuestions(false);
    }
  }
  function exportCsv() {
    const escape = (value: unknown) => {
      const raw = String(value ?? "");
      const safe = /^[\s]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    const rows = [
      ["student", "survey_type", "lesson", "rating", "difficulty", "answers", "created_at"],
      ...sortedReviews.map((item) => {
        const lesson = lessons.find((candidate) => candidate.id === item.lesson_id);
        const profile = profileById.get(item.user_id);
        const questionsForItem =
          item.kind === "course"
            ? courseQuestionsSaved
            : (feedbackQuestionLabelsByLesson.get(item.lesson_id ?? "") ?? new Map());
        const answerText = Object.entries(item.answers)
          .map(([id, value]) => {
            const label =
              item.kind === "course"
                ? (courseQuestionsSaved.find((question) => question.id === id)?.label ?? id)
                : ((questionsForItem as Map<string, string>).get(id) ?? id);
            const displayValue = (difficultyLabels[String(value)] ?? String(value)).replaceAll(
              "\n",
              " ",
            );
            return `${label}: ${displayValue}`;
          })
          .join("; ");
        return [
          profile?.full_name ?? profile?.login ?? "Студент",
          item.kind === "lesson" ? "Опрос по уроку" : "Итоговый опрос",
          lesson ? `День ${lesson.day_number}: ${lesson.title}` : "—",
          item.rating ?? "",
          item.difficulty ? (difficultyLabels[item.difficulty] ?? "Ответ записан") : "—",
          answerText,
          item.created_at,
        ];
      }),
    ];
    const blob = new Blob(["\ufeff" + rows.map((row) => row.map(escape).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "qa-start-feedback-filtered.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (loading)
    return (
      <div className="flex items-center gap-2 text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" /> Загружаем отзывы студентов и настройки…
      </div>
    );
  if (loadError)
    return (
      <div className="space-y-3 rounded-2xl border border-destructive/30 bg-card p-6">
        <h1 className="text-xl font-bold">Не удалось загрузить обратную связь</h1>
        <p className="text-sm text-muted-foreground">
          Проверь соединение. Ответы и настройки не изменены.
        </p>
        <Button onClick={() => void load()}>
          <RotateCw className="h-4 w-4" /> Повторить загрузку
        </Button>
      </div>
    );

  const clearFilters = () => {
    setStudentFilter("");
    setReviewGroupFilter("");
    setFeedbackLessonFilter("");
    setDateFrom("");
    setDateTo("");
    setRatingFilter("");
    setDifficultyFilter("");
    setReviewTypeFilter("all");
  };
  const difficultyCount = lessonCount;
  const highDifficultyCount = lessonReviews.filter((item) =>
    ["hard", "too_hard"].includes(item.difficulty ?? ""),
  ).length;
  const hardShare = difficultyCount
    ? Math.round((highDifficultyCount / difficultyCount) * 100)
    : null;
  const completionRate = completionTotals.required
    ? Math.min(100, Math.round((completionTotals.submitted / completionTotals.required) * 100))
    : null;
  const sortBy = (field: ReviewSort) => {
    if (reviewSort === field) setReviewSortAscending((current) => !current);
    else {
      setReviewSort(field);
      setReviewSortAscending(field !== "date");
    }
  };
  const setLessonSortBy = (field: typeof lessonSort) => {
    if (lessonSort === field) setLessonSortAscending((current) => !current);
    else {
      setLessonSort(field);
      setLessonSortAscending(field === "day");
    }
  };
  const renderQuestionBuilder = () => (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(260px,0.9fr)_minmax(0,1.35fr)]">
      <section className="rounded-xl border border-border bg-background p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="font-semibold">Вопросы · {activeQuestions.length}</h3>
          <Button size="sm" variant="outline" onClick={addActiveQuestion}>
            <Plus className="h-4 w-4" /> Добавить
          </Button>
        </div>
        <div className="space-y-1">
          {activeQuestions.map((question, index) => (
            <div
              key={question.id}
              draggable
              onDragStart={() => setDraggedQuestionIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (draggedQuestionIndex !== null) moveQuestionTo(draggedQuestionIndex, index);
                setDraggedQuestionIndex(null);
              }}
              onDragEnd={() => setDraggedQuestionIndex(null)}
              className={`flex items-center gap-1 rounded-lg border px-2 py-2 ${selectedQuestionId === question.id ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted/60"}`}
            >
              <GripVertical
                className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground"
                aria-label="Перетащить вопрос"
              />
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => setSelectedQuestionId(question.id)}
              >
                <span className="mr-2 text-xs font-semibold text-primary">{index + 1}.</span>
                <span className="block truncate text-sm font-medium">
                  {question.label || "Без названия"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {question.type === "rating"
                    ? "Оценка 1–10"
                    : question.type === "radio"
                      ? "Один вариант"
                      : "Развёрнутый ответ"}
                  {question.required ? " · обязательный" : " · необязательный"}
                </span>
              </button>
              <div className="flex shrink-0 flex-col">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  aria-label="Переместить вопрос выше"
                  disabled={index === 0}
                  onClick={() => moveQuestionTo(index, index - 1)}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  aria-label="Переместить вопрос ниже"
                  disabled={index === activeQuestions.length - 1}
                  onClick={() => moveQuestionTo(index, index + 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
          {!activeQuestions.length && (
            <p className="p-4 text-sm text-muted-foreground">Добавь первый вопрос опроса.</p>
          )}
        </div>
      </section>
      <section className="min-w-0 rounded-xl border border-border bg-background p-4">
        <h3 className="mb-3 font-semibold">Редактирование вопроса</h3>
        {selectedQuestion ? (
          <div className="space-y-4">
            <label className="block space-y-1 text-sm font-medium">
              Текст вопроса
              <Input
                maxLength={240}
                value={selectedQuestion.label}
                onChange={(event) =>
                  updateActiveQuestion(selectedQuestionIndex, { label: event.target.value })
                }
                aria-label="Текст вопроса"
              />
              <span className="text-xs font-normal text-muted-foreground">
                {selectedQuestion.label.length}/240
              </span>
            </label>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <label className="block space-y-1 text-sm font-medium">
                Тип ответа
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                  value={selectedQuestion.type}
                  onChange={(event) => {
                    const type = event.target.value as BuilderQuestion["type"];
                    updateActiveQuestion(selectedQuestionIndex, {
                      type,
                      options:
                        type === "radio"
                          ? (selectedQuestion.options ?? [
                              { label: "Вариант 1", value: "option_1" },
                              { label: "Вариант 2", value: "option_2" },
                            ])
                          : undefined,
                    });
                  }}
                >
                  <option value="rating">Шкала 1–10</option>
                  <option value="textarea">Развёрнутый ответ</option>
                  <option value="radio">Один вариант</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pb-2 text-sm">
                <Switch
                  checked={selectedQuestion.required}
                  onCheckedChange={(required) =>
                    updateActiveQuestion(selectedQuestionIndex, { required })
                  }
                />{" "}
                Обязательный
              </label>
            </div>
            {selectedQuestion.type === "radio" && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Варианты ответа</legend>
                {(selectedQuestion.options ?? []).map((option, index) => (
                  <div key={`${selectedQuestion.id}-${index}`} className="flex items-center gap-2">
                    <span className="w-6 text-center text-xs text-muted-foreground">
                      {index + 1}
                    </span>
                    <Input
                      value={option.label}
                      maxLength={120}
                      aria-label={`Вариант ответа ${index + 1}`}
                      onChange={(event) =>
                        updateActiveQuestion(selectedQuestionIndex, {
                          options: (selectedQuestion.options ?? []).map((item, optionIndex) =>
                            optionIndex === index ? { ...item, label: event.target.value } : item,
                          ),
                        })
                      }
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Удалить вариант ${index + 1}`}
                      disabled={(selectedQuestion.options ?? []).length <= 2}
                      onClick={() =>
                        updateActiveQuestion(selectedQuestionIndex, {
                          options: (selectedQuestion.options ?? []).filter(
                            (_, optionIndex) => optionIndex !== index,
                          ),
                        })
                      }
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={(selectedQuestion.options ?? []).length >= 20}
                  onClick={() =>
                    updateActiveQuestion(selectedQuestionIndex, {
                      options: [
                        ...(selectedQuestion.options ?? []),
                        {
                          label: `Вариант ${(selectedQuestion.options ?? []).length + 1}`,
                          value: `option_${Date.now()}`,
                        },
                      ],
                    })
                  }
                >
                  <Plus className="h-4 w-4" /> Добавить вариант
                </Button>
              </fieldset>
            )}
            <div className="border-t border-border pt-3">
              <Button
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  if (surveyMode === "lesson")
                    setQuestions((current) =>
                      current.filter((question) => question.id !== selectedQuestion.id),
                    );
                  else
                    setCourseQuestions((current) =>
                      current.filter((question) => question.id !== selectedQuestion.id),
                    );
                }}
              >
                <Trash2 className="h-4 w-4" /> Удалить вопрос
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Выбери вопрос слева или добавь новый.</p>
        )}
      </section>
    </div>
  );
  const openPreview = () => {
    if (!validateQuestionSet(activeQuestions, surveyMode === "course")) return;
    setPreviewAnswers({});
    setPreviewOpen(true);
  };
  const renderFilters = (compact = false) => (
    <div
      className={`grid min-w-0 gap-2 rounded-xl border border-border bg-card p-3 ${compact ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8"}`}
    >
      {!compact && (
        <label className="relative">
          <span className="sr-only">Поиск по студенту</span>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Поиск по студенту"
            value={studentFilter}
            onChange={(event) => setStudentFilter(event.target.value)}
          />
        </label>
      )}
      <select
        className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm"
        value={reviewGroupFilter}
        onChange={(event) => setReviewGroupFilter(event.target.value)}
        aria-label="Фильтр по учебному потоку"
      >
        <option value="">Все потоки</option>
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {group.name}
            {group.archived_at ? " · архив" : ""}
          </option>
        ))}
      </select>
      {!compact && (
        <select
          className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm"
          value={feedbackLessonFilter}
          onChange={(event) => setFeedbackLessonFilter(event.target.value)}
          aria-label="Фильтр по уроку"
        >
          <option value="">Все уроки</option>
          {lessons.map((lesson) => (
            <option key={lesson.id} value={lesson.id}>
              День {lesson.day_number}: {lesson.title}
            </option>
          ))}
        </select>
      )}
      <label className="relative">
        <CalendarDays className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          type="date"
          value={dateFrom}
          onChange={(event) => setDateFrom(event.target.value)}
          aria-label="Дата от"
        />
      </label>
      <label className="relative">
        <Input
          type="date"
          value={dateTo}
          onChange={(event) => setDateTo(event.target.value)}
          aria-label="Дата до"
        />
      </label>
      {!compact && (
        <select
          className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm"
          value={ratingFilter}
          onChange={(event) => setRatingFilter(event.target.value)}
          aria-label="Фильтр по оценке"
        >
          <option value="">Любая оценка</option>
          {Array.from({ length: 10 }, (_, index) => (
            <option key={index + 1} value={index + 1}>
              {index + 1}/10
            </option>
          ))}
        </select>
      )}
      {!compact && (
        <select
          className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm"
          value={difficultyFilter}
          onChange={(event) => setDifficultyFilter(event.target.value)}
          aria-label="Фильтр по сложности"
        >
          <option value="">Любая сложность</option>
          {Object.entries(difficultyLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      )}
      {!compact && (
        <select
          className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm"
          value={reviewTypeFilter}
          onChange={(event) => setReviewTypeFilter(event.target.value as "all" | ReviewKind)}
          aria-label="Тип опроса"
        >
          <option value="all">Все типы опроса</option>
          <option value="lesson">По уроку</option>
          <option value="course">Итоговый</option>
        </select>
      )}
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={clearFilters}>
          <X className="h-4 w-4" /> Сбросить
        </Button>
        {!compact && (
          <Button size="sm" onClick={exportCsv}>
            <Download className="h-4 w-4" /> CSV
          </Button>
        )}
      </div>
    </div>
  );
  const ratingPercent = (count: number) =>
    ratingCount ? Math.round((count / ratingCount) * 100) : 0;
  const difficultyPercent = (count: number) =>
    difficultyCount ? Math.round((count / difficultyCount) * 100) : 0;

  return (
    <div className="min-w-0 space-y-4 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Обратная связь курса
          </h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            Отзывы студентов, качество уроков и настройка опросов
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Автообновление раз в минуту
          </span>
          <Button variant="outline" size="sm" disabled={loading} onClick={() => void load()}>
            <RotateCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Обновить
          </Button>
        </div>
      </header>

      <Tabs value={activeTab} onValueChange={changeMainTab} className="min-w-0 space-y-4">
        <TabsList className="flex h-auto w-full max-w-full justify-start gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1">
          <TabsTrigger value="reviews">Отзывы студентов</TabsTrigger>
          <TabsTrigger value="lessons">Сводка по урокам</TabsTrigger>
          <TabsTrigger value="surveys">Опросы</TabsTrigger>
          <TabsTrigger value="groups">Настройки потоков</TabsTrigger>
        </TabsList>

        <TabsContent value="reviews" className="space-y-4">
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              icon={<MessageSquareText />}
              label="Всего отзывов"
              value={filteredReviews.length}
              detail={`из ${allReviews.length} · по активным фильтрам`}
            />
            <MetricCard
              icon={<Star />}
              label="Средняя оценка"
              value={average === null ? "—" : `${average.toFixed(1)} / 10`}
              detail={ratingCount ? `${ratingCount} оценок` : "Пока нет оценок"}
            />
            <MetricCard
              icon={<BarChart3 />}
              label="Медиана"
              value={median ?? "—"}
              detail={ratingCount ? `${ratingCount} оценок` : "Пока нет оценок"}
            />
            <MetricCard
              icon={<Activity />}
              label="Сложные уроки"
              value={hardShare === null ? "—" : `${hardShare}%`}
              detail={
                difficultyCount
                  ? `${highDifficultyCount} из ${difficultyCount} ответов «Сложно» / «Слишком сложно»`
                  : "Пока нет ответов о сложности"
              }
            />
          </section>

          <section className="grid min-w-0 gap-3 xl:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm">
              <h2 className="font-semibold">Распределение оценок (1–10)</h2>
              {ratingCount ? (
                <div
                  className="mt-4 grid h-36 grid-cols-10 items-end gap-2"
                  role="img"
                  aria-label="Распределение оценок по фильтрам"
                >
                  {distribution.map((count, index) => (
                    <div
                      key={index}
                      className="flex h-full flex-col items-center justify-end gap-1"
                    >
                      <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
                      <div className="flex w-full flex-1 items-end">
                        <div
                          className="w-full rounded-t bg-primary"
                          style={{
                            height: `${count ? Math.max(8, (count / Math.max(...distribution)) * 100) : 2}%`,
                            opacity: count ? 1 : 0.14,
                          }}
                        />
                      </div>
                      <span className="text-xs">{index + 1}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {ratingPercent(count)}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState text="Нет оценок по выбранным фильтрам." />
              )}
            </div>
            <div className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm">
              <h2 className="font-semibold">Распределение по сложности</h2>
              {difficultyCount ? (
                <div className="mt-4 space-y-3">
                  {difficultyDistribution.map(({ value, count }) => (
                    <div
                      key={value}
                      className="grid grid-cols-[minmax(100px,0.9fr)_minmax(60px,2fr)_auto] items-center gap-3 text-sm"
                    >
                      <span className="truncate text-muted-foreground">
                        {difficultyLabels[value]}
                      </span>
                      <div className="h-3 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary/80"
                          style={{ width: `${difficultyPercent(count)}%` }}
                        />
                      </div>
                      <span className="min-w-16 text-right tabular-nums">
                        {count} · {difficultyPercent(count)}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState text="Для итогового опроса сложность уроков не применяется." />
              )}
            </div>
          </section>

          {renderFilters()}
          <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div>
                <h2 className="font-semibold">Отзывы</h2>
                <p className="text-xs text-muted-foreground">
                  Экспорт CSV включает {sortedReviews.length} строк, соответствующих активным
                  фильтрам.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={exportCsv}>
                <Download className="h-4 w-4" /> Экспорт CSV
              </Button>
            </div>
            <div className="max-w-full overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    {(
                      [
                        ["student", "Студент"],
                        ["lesson", "Урок / опрос"],
                        ["rating", "Оценка"],
                        ["difficulty", "Сложность"],
                        ["date", "Дата и время"],
                      ] as [ReviewSort, string][]
                    ).map(([field, label]) => (
                      <th key={field} className="px-4 py-3 font-medium">
                        <button
                          className="inline-flex items-center gap-1 hover:text-foreground"
                          onClick={() => sortBy(field)}
                        >
                          {label}
                          {reviewSort === field && <span>{reviewSortAscending ? "↑" : "↓"}</span>}
                        </button>
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right font-medium">Действие</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sortedReviews.map((item) => {
                    const profile = profileById.get(item.user_id);
                    const lesson = lessons.find((row) => row.id === item.lesson_id);
                    return (
                      <tr
                        key={`${item.kind}-${item.id}`}
                        tabIndex={0}
                        role="button"
                        onClick={() => setSelectedReviewKey(`${item.kind}:${item.id}`)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedReviewKey(`${item.kind}:${item.id}`);
                          }
                        }}
                        className="cursor-pointer hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                      >
                        <td className="px-4 py-3 font-medium">
                          {profile?.full_name ?? "Студент"}
                          <span className="block text-xs font-normal text-muted-foreground">
                            {profile?.login ?? ""}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {item.kind === "course"
                            ? "Итоговый опрос"
                            : `День ${lesson?.day_number ?? "—"}: ${lesson?.title ?? "Урок"}`}
                        </td>
                        <td className="px-4 py-3">
                          {item.rating === null ? (
                            "—"
                          ) : (
                            <span className="rounded-md bg-primary/10 px-2 py-1 font-semibold text-primary">
                              {item.rating}/10
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {item.difficulty
                            ? (difficultyLabels[item.difficulty] ?? "Ответ записан")
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {new Date(item.created_at).toLocaleString("ru-RU")}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Просмотреть отзыв"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedReviewKey(`${item.kind}:${item.id}`);
                            }}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                  {!sortedReviews.length && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState text="Нет отзывов по выбранным фильтрам." />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="lessons" className="space-y-4">
          <section className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-[minmax(180px,1fr)_minmax(140px,0.7fr)_minmax(140px,0.7fr)]">
            <label className="text-xs text-muted-foreground">
              Учебный поток
              <select
                className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                value={reviewGroupFilter}
                onChange={(event) => setReviewGroupFilter(event.target.value)}
              >
                <option value="">Все потоки</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                    {group.archived_at ? " · архив" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Дата от
              <Input
                className="mt-1"
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Дата до
              <Input
                className="mt-1"
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
              />
            </label>
          </section>
          <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">Сводка по урокам</h2>
                <p className="text-xs text-muted-foreground">
                  Сложность и замечания рассчитаны по выбранному потоку и периоду.
                </p>
              </div>
              <div className="rounded-lg bg-primary/5 px-3 py-2 text-sm">
                <span className="text-muted-foreground">Заполнение обязательных опросов:</span>{" "}
                <strong>{completionRate === null ? "—" : `${completionRate}%`}</strong>
                <span className="ml-2 text-xs text-muted-foreground">
                  {completionTotals.submitted} / {completionTotals.required}
                </span>
              </div>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              Формула: уникальные отправленные обязательные отзывы ÷ число студентов × число
              обязательных уроков; учитываются правила потоков и исключения уроков.{" "}
              {reviewGroupFilter
                ? `Поток: ${selectedGroupId === reviewGroupFilter ? (selectedGroup?.name ?? "выбранный") : (groups.find((group) => group.id === reviewGroupFilter)?.name ?? "выбранный")}.`
                : `Всего студентов: ${studentCount}.`}
            </p>
            <div className="max-w-full overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    {(
                      [
                        ["day", "Урок"],
                        ["count", "Отзывы"],
                        ["average", "Средняя оценка"],
                        ["hardShare", "Высокая сложность"],
                      ] as [typeof lessonSort, string][]
                    ).map(([field, label]) => (
                      <th key={field} className="border-b px-3 py-3">
                        <button
                          className="inline-flex items-center gap-1 hover:text-foreground"
                          onClick={() => setLessonSortBy(field)}
                        >
                          {label}
                          {lessonSort === field && (lessonSortAscending ? "↑" : "↓")}
                        </button>
                      </th>
                    ))}
                    <th className="border-b px-3 py-3">Частое замечание</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sortedCourseStats.map(
                    ({ lesson, count, average: lessonAverage, hardShare: lessonHardShare }) => {
                      const rows = feedback.filter(
                        (item) =>
                          item.lesson_id === lesson.id &&
                          (!reviewGroupFilter ||
                            studentGroupsById.get(reviewGroupFilter)?.has(item.user_id)) &&
                          (!dateFrom || item.created_at.slice(0, 10) >= dateFrom) &&
                          (!dateTo || item.created_at.slice(0, 10) <= dateTo),
                      );
                      const comments = new Map<string, number>();
                      for (const item of rows)
                        for (const [questionId, answer] of Object.entries(item.answers ?? {})) {
                          const question = feedbackQuestionLabelsByLesson
                            .get(lesson.id)
                            ?.get(questionId);
                          if (!question || !/комментар|понят|неудоб|улучш/i.test(question))
                            continue;
                          const text = String(answer ?? "").trim();
                          if (text.length > 8) comments.set(text, (comments.get(text) ?? 0) + 1);
                        }
                      const repeatedComment = [...comments.entries()]
                        .sort((a, b) => b[1] - a[1])
                        .find(([, occurrences]) => occurrences >= 2)?.[0];
                      return (
                        <tr
                          key={lesson.id}
                          tabIndex={0}
                          role="button"
                          onClick={() => openSurveyForLesson(lesson.id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") openSurveyForLesson(lesson.id);
                          }}
                          className="cursor-pointer hover:bg-primary/5"
                        >
                          <td className="px-3 py-3 font-medium">
                            День {lesson.day_number}: {lesson.title}
                            {count < 10 && (
                              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">
                                Мало данных · {count}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 tabular-nums">{count || "—"}</td>
                          <td className="px-3 py-3">
                            {lessonAverage === null ? (
                              "—"
                            ) : (
                              <span className="font-semibold text-primary">
                                {lessonAverage.toFixed(1)} / 10
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {lessonHardShare === null
                              ? "—"
                              : `${Math.round(lessonHardShare * 100)}%`}
                          </td>
                          <td className="max-w-sm px-3 py-3 text-muted-foreground">
                            {repeatedComment
                              ? `${repeatedComment.slice(0, 100)} · ${comments.get(repeatedComment)} раза`
                              : "—"}
                          </td>
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="surveys" className="space-y-4">
          <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <div className="border-b border-border p-4">
              <h2 className="text-lg font-semibold">Конструктор опросов</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Сохранение меняет шаблон для будущих ответов; уже отправленные ответы остаются без
                изменений.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={surveyMode === "lesson" ? "default" : "outline"}
                  onClick={() => changeSurveyMode("lesson")}
                >
                  Опросы по урокам
                </Button>
                <Button
                  size="sm"
                  variant={surveyMode === "course" ? "default" : "outline"}
                  onClick={() => changeSurveyMode("course")}
                >
                  Итоговый опрос
                </Button>
              </div>
            </div>
            <div className="space-y-4 p-4">
              {surveyMode === "lesson" ? (
                <>
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="text-sm font-medium">
                      Урок
                      <select
                        className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
                        value={lessonId}
                        onChange={(event) => changeLesson(event.target.value)}
                      >
                        {lessons.map((lesson) => (
                          <option key={lesson.id} value={lesson.id}>
                            День {lesson.day_number}: {lesson.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm font-medium">
                      Показывать опрос
                      <select
                        className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
                        value={override}
                        onChange={(event) => setOverride(event.target.value as typeof override)}
                      >
                        <option value="inherit">По настройкам потока</option>
                        <option value="on">Показывать для этого урока</option>
                        <option value="off">Не показывать для этого урока</option>
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/15 bg-primary/5 p-3">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <Switch
                        checked={useCommonTemplate}
                        onCheckedChange={(enabled) => {
                          setUseCommonTemplate(enabled);
                          if (enabled) setQuestions(commonTemplate);
                        }}
                      />{" "}
                      Использовать общий шаблон вопросов
                    </label>
                    {useCommonTemplate && (
                      <span className="text-xs font-medium text-primary">
                        Изменения затронут все уроки с общим шаблоном
                      </span>
                    )}
                  </div>
                  {!useCommonTemplate && (
                    <p className="text-xs text-muted-foreground">
                      Вопросы настраиваются только для выбранного урока.
                    </p>
                  )}
                </>
              ) : (
                <div className="rounded-lg border border-primary/15 bg-primary/5 p-3 text-sm text-muted-foreground">
                  Итоговый опрос после 14-го дня настраивается независимо от опросов по урокам.
                </div>
              )}
              {renderQuestionBuilder()}
            </div>
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card/95 p-3 backdrop-blur">
              <Button variant="outline" onClick={addActiveQuestion}>
                <Plus className="h-4 w-4" /> Добавить вопрос
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={openPreview}>
                  Предпросмотр
                </Button>
                <Button
                  onClick={() => void (surveyMode === "lesson" ? save() : saveCourseQuestions())}
                  disabled={
                    surveyMode === "lesson"
                      ? saving || !questions.length
                      : savingCourseQuestions || !courseQuestions.length
                  }
                >
                  {saving || savingCourseQuestions ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}{" "}
                  Сохранить настройки
                </Button>
              </div>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="groups" className="space-y-4">
          <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <div className="mb-4">
              <h2 className="font-semibold">Настройки потоков</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Поток 0 настраивается наравне с остальными. Если студент состоит в нескольких
                потоках, применяются наиболее строгие правила.
              </p>
            </div>
            {groups.length ? (
              <div className="max-w-3xl space-y-4">
                <label className="block text-sm font-medium">
                  Учебный поток
                  <select
                    className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
                    value={selectedGroupId}
                    onChange={(event) => changeSelectedGroup(event.target.value)}
                    aria-label="Выбрать поток для настроек обратной связи"
                  >
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                        {group.archived_at ? " · архив" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedGroup && groupDraft && (
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {[
                      {
                        key: "lesson_feedback_required" as const,
                        title: "Обязательные отзывы по урокам",
                        help: "Студент должен отправить отзыв, чтобы продолжить обучение.",
                      },
                      {
                        key: "allow_feedback_skip" as const,
                        title: "Разрешить пропустить обязательный опрос урока",
                        help: "Показывать студенту действие явного пропуска для этого потока.",
                      },
                      {
                        key: "course_feedback_required" as const,
                        title: "Обязательный итоговый опрос после 14-го дня",
                        help: "Потребовать заполнить итоговый опрос после итогового теста.",
                      },
                    ].map(({ key, title, help }) => (
                      <label key={key} className="flex items-center justify-between gap-4 p-4">
                        <span>
                          <span className="block text-sm font-medium">{title}</span>
                          <span className="mt-1 block text-xs text-muted-foreground">{help}</span>
                        </span>
                        <Switch
                          checked={groupDraft[key]}
                          disabled={
                            savingGroupId !== null ||
                            (key === "allow_feedback_skip" && !groupDraft.lesson_feedback_required)
                          }
                          onCheckedChange={(checked) =>
                            setGroupDraft((current) =>
                              current ? { ...current, [key]: checked } : current,
                            )
                          }
                          aria-label={`${title} для потока ${selectedGroup.name}`}
                        />
                      </label>
                    ))}
                  </div>
                )}
                <div className="flex justify-end">
                  <Button
                    onClick={() => void saveGroupSettings()}
                    disabled={!groupEditorDirty || Boolean(savingGroupId)}
                  >
                    {savingGroupId ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}{" "}
                    Сохранить настройки потока
                  </Button>
                </div>
              </div>
            ) : (
              <EmptyState text="Учебных потоков пока нет. Создай поток и назначь студентов в разделе «Студенты»." />
            )}
          </section>
        </TabsContent>
      </Tabs>

      <Sheet
        open={selectedReviewKey !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedReviewKey(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {selectedReview && (
            <>
              <SheetHeader className="mb-5 pr-8 text-left">
                <SheetTitle>
                  {profileById.get(selectedReview.user_id)?.full_name ?? "Студент"}
                </SheetTitle>
                <SheetDescription>
                  {selectedReview.kind === "lesson"
                    ? `Отзыв · День ${lessons.find((lesson) => lesson.id === selectedReview.lesson_id)?.day_number ?? "—"}: ${lessons.find((lesson) => lesson.id === selectedReview.lesson_id)?.title ?? "Урок"}`
                    : "Итоговый опрос о курсе"}{" "}
                  · {new Date(selectedReview.created_at).toLocaleString("ru-RU")}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-3">
                {selectedReview.rating !== null && (
                  <div className="rounded-lg bg-primary/5 p-3">
                    <span className="text-xs text-muted-foreground">Общая оценка</span>
                    <p className="text-xl font-bold text-primary">{selectedReview.rating} / 10</p>
                  </div>
                )}
                {selectedReview.difficulty && (
                  <div className="rounded-lg border border-border p-3">
                    <span className="text-xs text-muted-foreground">Сложность урока</span>
                    <p className="font-medium">
                      {difficultyLabels[selectedReview.difficulty] ?? "Ответ записан"}
                    </p>
                  </div>
                )}
                {(selectedReview.kind === "course"
                  ? courseQuestionsSaved
                  : feedbackSettings.find(
                        (setting) => setting.lesson_id === selectedReview.lesson_id,
                      )?.use_common_template === false
                    ? (feedbackSettings.find(
                        (setting) => setting.lesson_id === selectedReview.lesson_id,
                      )?.questions ?? [])
                    : commonTemplate
                ).map((question) => {
                  const answer = selectedReview.answers[question.id];
                  const option =
                    question.type === "radio"
                      ? question.options?.find((item) => item.value === String(answer))
                      : null;
                  return (
                    <article key={question.id} className="rounded-lg border border-border p-3">
                      <h3 className="text-sm font-medium">{question.label}</h3>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                        {answer === undefined || answer === null || answer === ""
                          ? "Ответ не указан"
                          : (option?.label ?? difficultyLabels[String(answer)] ?? String(answer))}
                      </p>
                    </article>
                  );
                })}
                {Object.entries(selectedReview.answers)
                  .filter(
                    ([id]) =>
                      !(
                        selectedReview.kind === "course"
                          ? courseQuestionsSaved
                          : feedbackSettings.find(
                                (setting) => setting.lesson_id === selectedReview.lesson_id,
                              )?.use_common_template === false
                            ? (feedbackSettings.find(
                                (setting) => setting.lesson_id === selectedReview.lesson_id,
                              )?.questions ?? [])
                            : commonTemplate
                      ).some((question) => question.id === id),
                  )
                  .map(([id, answer], index) => (
                    <article key={id} className="rounded-lg border border-border p-3">
                      <h3 className="text-sm font-medium">Дополнительный ответ {index + 1}</h3>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                        {difficultyLabels[String(answer)] ?? String(answer)}
                      </p>
                    </article>
                  ))}
                {selectedReview.comment && (
                  <article className="rounded-lg border border-border p-3">
                    <h3 className="text-sm font-medium">Комментарий</h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                      {selectedReview.comment}
                    </p>
                  </article>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Предпросмотр опроса</DialogTitle>
            <DialogDescription>
              Так этот опрос увидит студент. Введённые здесь ответы никуда не отправляются.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {activeQuestions.map((question, index) => (
              <fieldset key={question.id} className="space-y-2 rounded-lg border border-border p-3">
                <legend className="px-1 text-sm font-medium">
                  {index + 1}. {question.label || "Без названия"}
                  {question.required ? " *" : ""}
                </legend>
                {question.type === "rating" ? (
                  <div className="flex flex-wrap gap-1">
                    {Array.from({ length: 10 }, (_, idx) => idx + 1).map((score) => (
                      <button
                        key={score}
                        type="button"
                        aria-pressed={previewAnswers[question.id] === score}
                        onClick={() =>
                          setPreviewAnswers((current) => ({ ...current, [question.id]: score }))
                        }
                        className={`h-9 w-9 rounded-lg border text-sm ${previewAnswers[question.id] === score ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"}`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                ) : question.type === "radio" ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(question.options ?? []).map((option) => (
                      <label
                        key={option.value}
                        className="flex items-center gap-2 rounded-md border border-border p-2 text-sm"
                      >
                        <input
                          type="radio"
                          name={`preview-${question.id}`}
                          checked={previewAnswers[question.id] === option.value}
                          onChange={() =>
                            setPreviewAnswers((current) => ({
                              ...current,
                              [question.id]: option.value,
                            }))
                          }
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                ) : (
                  <Textarea
                    rows={3}
                    value={String(previewAnswers[question.id] ?? "")}
                    onChange={(event) =>
                      setPreviewAnswers((current) => ({
                        ...current,
                        [question.id]: event.target.value,
                      }))
                    }
                    placeholder="Напиши ответ…"
                  />
                )}
              </fieldset>
            ))}
          </div>
          <div className="flex justify-end border-t border-border pt-3">
            <Button variant="outline" onClick={() => setPreviewAnswers({})}>
              Очистить тестовые ответы
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  detail: string;
}) {
  return (
    <article className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-2xl font-extrabold tabular-nums">{value}</p>
        <p className="line-clamp-2 text-xs text-muted-foreground">{detail}</p>
      </div>
    </article>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{text}</p>;
}

function validateQuestionSet(questions: BuilderQuestion[], course: boolean) {
  if (!questions.length) {
    toast.error("Добавь хотя бы один вопрос");
    return false;
  }
  if (questions.some((question) => !question.label.trim() || question.label.trim().length > 240)) {
    toast.error("У каждого вопроса должен быть текст до 240 символов");
    return false;
  }
  if (new Set(questions.map((question) => question.id)).size !== questions.length) {
    toast.error("ID вопросов должны быть уникальными");
    return false;
  }
  const ratings = questions.filter((question) => question.type === "rating" && question.required);
  if (ratings.length !== 1) {
    toast.error("Оставь один обязательный вопрос со шкалой 1–10");
    return false;
  }
  if (!course) {
    const requiredDifficulty = questions.some(
      (question) =>
        question.type === "radio" &&
        question.required &&
        ["too_easy", "normal", "hard", "too_hard"].every((value) =>
          question.options?.some((option) => option.value === value),
        ),
    );
    if (!requiredDifficulty) {
      toast.error("Оставь обязательный вопрос со стандартными вариантами сложности урока");
      return false;
    }
  }
  if (
    questions.some(
      (question) =>
        question.type === "radio" &&
        ((question.options?.length ?? 0) < 2 ||
          new Set(question.options?.map((option) => option.value)).size !==
            question.options?.length ||
          question.options?.some((option) => !option.label.trim())),
    )
  ) {
    toast.error("В вопросе с вариантами нужно не менее двух вариантов с уникальными значениями");
    return false;
  }
  return true;
}
