import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import archieIdleAvatar from "@/assets/archie-idle-256.png";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Loader2,
  Paperclip,
  Send,
  Star,
  X,
} from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { HomeworkMessageEditor } from "@/components/homework-message-editor";
import { FinalQuiz } from "@/components/final-quiz";
import { InteractiveLesson } from "@/components/interactive-lesson";
import { LessonGuide } from "@/components/lesson-guide";
import { NotificationBell } from "@/components/notification-bell";
import { HolidayGarland } from "@/components/holiday-garland";
import { LessonRichContent } from "@/components/lesson-rich-content";
import { SqlSandboxHomework, type SavedSqlSandboxAttempt } from "@/components/sql-sandbox-homework";
import { ArchieChat } from "@/components/archie-chat";
import type { SqlSandboxConfig } from "@/lib/interactive-lesson";
import { getSqlSandboxProgress, type SqlSandboxResult } from "@/lib/sql-sandbox";
import { formatCourseDate } from "@/lib/course-schedule";
import type { LessonGuideVariant } from "@/lib/lesson-guide";
import { isBlockRequired, LessonBlock, stringValue } from "@/lib/interactive-lesson";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { homeworkMessageHasContent } from "@/lib/homework-message";
import {
  progressQueueKey,
  queuePendingProgressIds,
  readPendingProgressIds,
  removePendingProgressIds,
} from "@/lib/lesson-progress";
import {
  getStudentHomeworkStatus,
  listHomeworkMessages,
  submitHomeworkForCurrentUser,
} from "@/server/homework.functions";
import { getStudentLessonData } from "@/server/lesson-content.functions";
import { saveLessonQuestionAnswer } from "@/server/lesson-question-answers.functions";
import { completeLessonForCurrentUser } from "@/server/lesson-access.functions";
import { markLessonBlocksCompleted } from "@/server/lesson-progress.functions";
import { submitSqlSandboxAttempt } from "@/server/sql-sandbox-assessment.functions";
import {
  getStudentLessonFeedback,
  skipLessonFeedback,
  submitLessonFeedback,
  type FeedbackQuestion,
} from "@/server/lesson-feedback.functions";
import {
  getStudentCourseFeedback,
  submitStudentCourseFeedback,
  type CourseFeedbackQuestion,
} from "@/server/course-feedback.functions";

export const Route = createFileRoute("/lessons/$day")({
  validateSearch: z.object({ focus: z.literal("homework").optional() }),
  head: () => ({
    links: [{ rel: "preload", as: "image", href: archieIdleAvatar, type: "image/png" }],
  }),
  component: LessonPage,
});

type Lesson = {
  id: string;
  day_number: number;
  title: string;
  description: string;
  video_url: string | null;
  content_md: string;
  homework_md: string;
};

type Submission = {
  id: string;
  user_id: string;
  content: string;
  status: "pending" | "approved" | "rejected" | "awaiting_mentor";
  feedback: string | null;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

type Attachment = {
  name: string;
  type: string;
  size: number;
  dataUrl?: string;
  path?: string;
  url?: string;
};

type HomeworkMessage = {
  id: string;
  author_id: string | null;
  author_role: "student" | "mentor";
  author_name?: string | null;
  author_avatar_url?: string | null;
  body: string;
  attachments: Attachment[];
  created_at: string;
};

type ProfileMini = { id: string; full_name: string | null; avatar_url: string | null };

type LessonNavigationTone = "dashboard" | "previous" | "next";

function LessonNavigationButton({
  tone,
  ...props
}: Omit<ButtonProps, "variant" | "size"> & { tone: LessonNavigationTone }) {
  const variantByTone = {
    dashboard: "outline",
    previous: "soft",
    next: "hero",
  } as const;

  return <Button {...props} variant={variantByTone[tone]} size="lg" />;
}

function BackToDashboardButton({ onClick }: { onClick: () => void }) {
  return (
    <LessonNavigationButton tone="dashboard" onClick={onClick}>
      <ArrowLeft className="h-4 w-4" /> В кабинет
    </LessonNavigationButton>
  );
}

function LessonPage() {
  const { day } = Route.useParams();
  const { focus } = Route.useSearch();
  const dayNum = parseInt(day, 10);
  const { user, session, loading: authLoading, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [completed, setCompleted] = useState(false);
  const [finalQuizPassed, setFinalQuizPassed] = useState(false);
  const [blocks, setBlocks] = useState<LessonBlock[]>([]);
  const [savedQuestionAnswers, setSavedQuestionAnswers] = useState<Record<string, number[]>>({});
  const [viewedBlockIds, setViewedBlockIds] = useState<string[]>([]);
  const [completingLesson, setCompletingLesson] = useState(false);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [feedbackEnabled, setFeedbackEnabled] = useState(false);
  const [feedbackRequired, setFeedbackRequired] = useState(false);
  const [feedbackAvailable, setFeedbackAvailable] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackSkipAllowed, setFeedbackSkipAllowed] = useState(false);
  const [feedbackQuestions, setFeedbackQuestions] = useState<FeedbackQuestion[]>([]);
  const [feedbackAnswers, setFeedbackAnswers] = useState<Record<string, string | number>>({});
  const [courseFeedbackEnabled, setCourseFeedbackEnabled] = useState(false);
  const [courseFeedbackRequired, setCourseFeedbackRequired] = useState(false);
  const [courseFeedbackAvailable, setCourseFeedbackAvailable] = useState(false);
  const [courseFeedbackSubmitted, setCourseFeedbackSubmitted] = useState(false);
  const [courseFeedbackQuestions, setCourseFeedbackQuestions] = useState<CourseFeedbackQuestion[]>(
    [],
  );
  const [courseFeedbackAnswers, setCourseFeedbackAnswers] = useState<
    Record<string, string | number>
  >({});
  const [sendingCourseFeedback, setSendingCourseFeedback] = useState(false);
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [skippingFeedback, setSkippingFeedback] = useState(false);
  const [sqlSandboxAttempts, setSqlSandboxAttempts] = useState<SavedSqlSandboxAttempt[]>([]);
  const [messages, setMessages] = useState<HomeworkMessage[]>([]);
  const [hwText, setHwText] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [lessonAdminAccess, setLessonAdminAccess] = useState(false);
  const [locked, setLocked] = useState(false);
  const [sequenceLocked, setSequenceLocked] = useState(false);
  const [previousLessonDay, setPreviousLessonDay] = useState<number | null>(null);
  const [lessonOpensAt, setLessonOpensAt] = useState<string | null>(null);
  const [courseStartAt, setCourseStartAt] = useState<string | null>(null);
  const [availableDay, setAvailableDay] = useState(0);
  const [saving, setSaving] = useState(false);
  const [finalQuizActive, setFinalQuizActive] = useState(false);
  const [finalQuizExitRequest, setFinalQuizExitRequest] = useState(0);
  const [finalQuizExitDestination, setFinalQuizExitDestination] = useState<
    "dashboard" | number | null
  >(null);
  const loadedLessonKeyRef = useRef<string | null>(null);
  const lessonLoadRequestRef = useRef(0);
  const focusedHomeworkKeyRef = useRef<string | null>(null);
  const pendingBlockIdsRef = useRef(new Set<string>());
  const progressSyncInFlightRef = useRef(false);
  const sqlHomeworkCompletionAttemptsRef = useRef(new Set<string>());
  const lessonCompletionInFlightRef = useRef(false);
  const canPreviewAllLessons = isAdmin || lessonAdminAccess;

  const leaveFinalQuiz = (destination: "dashboard" | number) => {
    setFinalQuizExitDestination(destination);
    setFinalQuizExitRequest((request) => request + 1);
  };

  const returnToDashboard = () => {
    if (dayNum === 14 && finalQuizActive) {
      leaveFinalQuiz("dashboard");
      return;
    }
    navigate({ to: "/dashboard" });
  };

  useEffect(() => {
    if (!authLoading && !user) navigate({ to: "/auth" });
  }, [user, authLoading, navigate]);

  useEffect(() => {
    const shouldFocusHomework =
      focus === "homework" ||
      (typeof window !== "undefined" && window.location.hash === "#homework");
    if (!shouldFocusHomework || loading || !lesson || !submission) return;
    const focusKey = `${lesson.id}:${submission.id}`;
    if (focusedHomeworkKeyRef.current === focusKey) return;

    let secondFrame: number | null = null;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        const homework = document.getElementById("homework");
        if (!homework) return;
        const headerHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
        const top = homework.getBoundingClientRect().top + window.scrollY - headerHeight - 16;
        focusedHomeworkKeyRef.current = focusKey;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame !== null) window.cancelAnimationFrame(secondFrame);
    };
  }, [focus, lesson, loading, messages.length, submission]);

  useEffect(() => {
    if (!user?.id || !session?.access_token || isNaN(dayNum)) return;
    const lessonKey = `${user.id}:${dayNum}`;
    if (loadedLessonKeyRef.current === lessonKey) return;
    loadedLessonKeyRef.current = lessonKey;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, session?.access_token, dayNum]);

  useAutoRefresh(() => load(), {
    enabled: Boolean(user) && !authLoading && !loading && !saving && (locked || loadError),
  });

  async function load() {
    const requestId = ++lessonLoadRequestRef.current;
    setLoading(true);
    setLoadError(false);
    setFinalQuizPassed(false);
    setSubmission(null);
    setMessages([]);
    setAttachments([]);
    setLocked(false);
    setSequenceLocked(false);
    setPreviousLessonDay(null);
    setLessonOpensAt(null);
    setCourseStartAt(null);
    setAvailableDay(0);
    setBlocks([]);
    setSavedQuestionAnswers({});
    setViewedBlockIds([]);
    setSqlSandboxAttempts([]);
    setFeedbackEnabled(false);
    setFeedbackRequired(false);
    setFeedbackAvailable(false);
    setFeedbackSubmitted(false);
    setFeedbackSkipAllowed(false);
    setFeedbackQuestions([]);
    setFeedbackAnswers({});
    setLessonAdminAccess(false);

    if (!session?.access_token) {
      setLoading(false);
      return;
    }
    try {
      const lessonData = await getStudentLessonData({
        data: { accessToken: session.access_token, dayNumber: dayNum },
      });
      if (requestId !== lessonLoadRequestRef.current) return;
      const hasAdminAccess = Boolean(lessonData.isAdmin);
      setLessonAdminAccess(hasAdminAccess);
      const l = lessonData.lesson;
      if (!l) {
        setLesson(null);
        setCompleted(false);
        setLocked(Boolean(lessonData.lock));
        setSequenceLocked(Boolean(lessonData.lock?.sequenceLocked));
        setPreviousLessonDay(lessonData.lock?.previousLessonDay ?? null);
        setLessonOpensAt(lessonData.lock?.opensAt ?? null);
        setCourseStartAt(lessonData.lock?.courseStartAt ?? null);
        setAvailableDay(lessonData.currentDay);
        setHwText("");
        setLoading(false);
        return;
      }
      setLesson(l as Lesson);
      if (!hasAdminAccess) {
        const feedbackState = await getStudentLessonFeedback({
          data: { accessToken: session.access_token, lessonId: l.id },
        });
        if (requestId !== lessonLoadRequestRef.current) return;
        setFeedbackEnabled(feedbackState.enabled);
        setFeedbackRequired(feedbackState.required);
        setFeedbackAvailable(feedbackState.available);
        setFeedbackSubmitted(feedbackState.submitted || feedbackState.skipped);
        setFeedbackSkipAllowed(feedbackState.allowSkip);
        setFeedbackQuestions(feedbackState.questions);
      }
      if (dayNum === 14 && !hasAdminAccess) {
        const courseFeedbackState = await getStudentCourseFeedback({
          data: { accessToken: session.access_token },
        });
        if (requestId !== lessonLoadRequestRef.current) return;
        setCourseFeedbackEnabled(courseFeedbackState.enabled || courseFeedbackState.submitted);
        setCourseFeedbackRequired(courseFeedbackState.required);
        setCourseFeedbackAvailable(courseFeedbackState.available);
        setCourseFeedbackSubmitted(courseFeedbackState.submitted);
        setCourseFeedbackQuestions(courseFeedbackState.questions);
      } else {
        setCourseFeedbackEnabled(false);
        setCourseFeedbackRequired(false);
        setCourseFeedbackAvailable(false);
        setCourseFeedbackSubmitted(false);
        setCourseFeedbackQuestions([]);
        setCourseFeedbackAnswers({});
      }
      setCourseStartAt(lessonData.courseStartAt);
      setAvailableDay(hasAdminAccess ? 14 : lessonData.currentDay);
      const hasPassedFinalQuiz = Boolean(lessonData.finalQuizPassed);
      setFinalQuizPassed(hasPassedFinalQuiz);
      setCompleted(dayNum === 14 ? hasPassedFinalQuiz : Boolean(lessonData.progress?.completed));
      setBlocks((lessonData.blocks ?? []) as LessonBlock[]);
      setSavedQuestionAnswers(lessonData.savedQuestionAnswers ?? {});
      const serverViewedIds = (lessonData.blockProgress ?? []).map((row) => row.block_id);
      const queuedViewedIds =
        typeof window === "undefined" || !user?.id
          ? []
          : readPendingProgressIds(window.localStorage, progressQueueKey(user.id, l.id));
      setViewedBlockIds(Array.from(new Set([...serverViewedIds, ...queuedViewedIds])));
      setSqlSandboxAttempts((lessonData.sqlSandboxAttempts ?? []) as SavedSqlSandboxAttempt[]);
      if (lessonData.submission) {
        const currentSubmission = lessonData.submission as Submission;
        setSubmission(currentSubmission);
        setHwText(currentSubmission.status === "rejected" ? "" : currentSubmission.content);
        // Message history is secondary to lesson content. Load it after the
        // lesson becomes interactive so a slow thread lookup cannot block study.
        void loadMessages(currentSubmission, requestId);
      } else {
        setHwText("");
      }
      setLoading(false);
    } catch {
      if (requestId !== lessonLoadRequestRef.current) return;
      setLoadError(true);
      setLoading(false);
    }
  }

  async function markBlocksCompleted(blockIds: string[]) {
    if (!lesson || !user) return false;
    const previouslyViewed = new Set(viewedBlockIds);
    const pendingIds = Array.from(new Set(blockIds)).filter(
      (id) => !previouslyViewed.has(id) && !pendingBlockIdsRef.current.has(id),
    );
    if (pendingIds.length === 0) return true;
    pendingIds.forEach((id) => pendingBlockIdsRef.current.add(id));
    const key = progressQueueKey(user.id, lesson.id);
    if (typeof window !== "undefined") {
      queuePendingProgressIds(window.localStorage, key, pendingIds);
    }
    try {
      if (!session?.access_token) throw new Error("Сессия истекла");
      const result = await markLessonBlocksCompleted({
        data: { accessToken: session.access_token, blockIds: pendingIds },
      });
      pendingIds.forEach((id) => pendingBlockIdsRef.current.delete(id));
      if (!result.saved) {
        removePendingProgressIds(window.localStorage, key, pendingIds);
        return false;
      }
      removePendingProgressIds(window.localStorage, key, pendingIds);
      setViewedBlockIds((ids) => Array.from(new Set([...ids, ...pendingIds])));
      void refreshFeedbackState();
      return true;
    } catch {
      pendingIds.forEach((id) => pendingBlockIdsRef.current.delete(id));
      // Keep the queued ids so a transient network failure can be retried. The
      // server still validates every assessment before persisting them.
      return false;
    }
  }

  async function refreshFeedbackState() {
    if (!lesson || !session?.access_token) return;
    try {
      const state = await getStudentLessonFeedback({
        data: { accessToken: session.access_token, lessonId: lesson.id },
      });
      setFeedbackEnabled(state.enabled);
      setFeedbackRequired(state.required);
      setFeedbackAvailable(state.available);
      setFeedbackSubmitted(state.submitted || state.skipped);
      setFeedbackSkipAllowed(state.allowSkip);
    } catch {
      // Survey visibility can retry later and never changes lesson progress.
    }
  }

  async function refreshCourseFeedbackState() {
    if (!session?.access_token) return;
    try {
      const state = await getStudentCourseFeedback({
        data: { accessToken: session.access_token },
      });
      setCourseFeedbackEnabled(state.enabled || state.submitted);
      setCourseFeedbackRequired(state.required);
      setCourseFeedbackAvailable(state.available);
      setCourseFeedbackSubmitted(state.submitted);
      setCourseFeedbackQuestions(state.questions);
    } catch {
      // The final survey can retry on a later page load.
    }
  }

  async function sendFeedback() {
    if (!lesson || !session?.access_token || sendingFeedback) return;
    setSendingFeedback(true);
    try {
      await submitLessonFeedback({
        data: { accessToken: session.access_token, lessonId: lesson.id, answers: feedbackAnswers },
      });
      setFeedbackSubmitted(true);
      toast.success("Спасибо! Отзыв сохранён.");
      if (feedbackRequired && !completed) await completeLesson();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отправить отзыв");
    } finally {
      setSendingFeedback(false);
    }
  }

  async function sendCourseFeedback() {
    if (!session?.access_token || sendingCourseFeedback) return;
    setSendingCourseFeedback(true);
    try {
      await submitStudentCourseFeedback({
        data: { accessToken: session.access_token, answers: courseFeedbackAnswers },
      });
      setCourseFeedbackSubmitted(true);
      setCourseFeedbackAvailable(false);
      toast.success("Спасибо за отзыв о курсе! Ответ сохранён.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отправить итоговый отзыв");
    } finally {
      setSendingCourseFeedback(false);
    }
  }

  async function skipFeedback() {
    if (!lesson || !session?.access_token || skippingFeedback || sendingFeedback) return;
    setSkippingFeedback(true);
    try {
      await skipLessonFeedback({
        data: { accessToken: session.access_token, lessonId: lesson.id },
      });
      setFeedbackSubmitted(true);
      setFeedbackAvailable(false);
      toast.success("Опрос пропущен.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось пропустить опрос");
    } finally {
      setSkippingFeedback(false);
    }
  }

  async function saveQuestionAnswer(blockId: string, selectedIndexes: number[]) {
    if (!lesson || !session?.access_token) return false;
    try {
      const result = await saveLessonQuestionAnswer({
        data: { accessToken: session.access_token, blockId, selectedIndexes },
      });
      return result;
    } catch {
      return false;
    }
  }

  useEffect(() => {
    if (!lesson || !user || blocks.length === 0 || typeof window === "undefined") return;

    const key = progressQueueKey(user.id, lesson.id);
    const validBlockIds = new Set(blocks.map((block) => block.id));
    let disposed = false;

    const syncQueuedProgress = async () => {
      if (disposed || progressSyncInFlightRef.current || !navigator.onLine) return;
      const queuedIds = readPendingProgressIds(window.localStorage, key);
      const validIds = queuedIds.filter((id) => validBlockIds.has(id));
      const staleIds = queuedIds.filter((id) => !validBlockIds.has(id));
      if (staleIds.length > 0) removePendingProgressIds(window.localStorage, key, staleIds);
      if (validIds.length === 0) return;

      progressSyncInFlightRef.current = true;
      try {
        if (!session?.access_token) return;
        const result = await markLessonBlocksCompleted({
          data: { accessToken: session.access_token, blockIds: validIds },
        });
        if (result.saved) {
          removePendingProgressIds(window.localStorage, key, validIds);
          setViewedBlockIds((ids) => Array.from(new Set([...ids, ...validIds])));
        } else {
          removePendingProgressIds(window.localStorage, key, validIds);
          setViewedBlockIds((ids) => ids.filter((id) => !validIds.includes(id)));
        }
      } catch {
        // Keep queued marks for the next online/focus retry.
      } finally {
        progressSyncInFlightRef.current = false;
      }
    };

    void syncQueuedProgress();
    const intervalId = window.setInterval(() => void syncQueuedProgress(), 20_000);
    const onReconnect = () => void syncQueuedProgress();
    const onFocus = () => void syncQueuedProgress();
    window.addEventListener("online", onReconnect);
    window.addEventListener("focus", onFocus);

    return () => {
      disposed = true;
      window.clearInterval(intervalId);
      window.removeEventListener("online", onReconnect);
      window.removeEventListener("focus", onFocus);
    };
  }, [blocks, lesson, session?.access_token, user]);

  async function completeLesson() {
    if (
      !lesson ||
      !user ||
      lesson.day_number === 14 ||
      completed ||
      lessonCompletionInFlightRef.current
    )
      return;
    lessonCompletionInFlightRef.current = true;
    setCompletingLesson(true);
    if (!session?.access_token) {
      lessonCompletionInFlightRef.current = false;
      setCompletingLesson(false);
      toast.error("Не удалось подтвердить сессию. Войди заново");
      return;
    }
    let result: Awaited<ReturnType<typeof completeLessonForCurrentUser>> | undefined;
    try {
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          result = await completeLessonForCurrentUser({
            data: { accessToken: session.access_token, lessonId: lesson.id },
          });
          lastError = undefined;
          break;
        } catch (error) {
          lastError = error;
          if (attempt < 2) {
            await new Promise((resolve) => window.setTimeout(resolve, 500 * (attempt + 1)));
          }
        }
      }
      if (lastError !== undefined) throw lastError;
      if (!result) throw new Error("Lesson completion returned no result");
    } catch {
      lessonCompletionInFlightRef.current = false;
      setCompletingLesson(false);
      toast.error("Не удалось завершить урок. Попробуйте ещё раз.");
      return;
    }
    lessonCompletionInFlightRef.current = false;
    setCompletingLesson(false);
    if (!result.completed) {
      if (result.requirementsIncomplete) {
        toast.error("Сначала выполни обязательные шаги текущего урока.");
      } else if (result.homeworkPending) {
        // A human-reviewed assignment must be accepted before lesson completion.
      } else if (result.feedbackPending) {
        // The zero cohort submits feedback before progression is recorded.
      } else {
        toast.error("Урок пока не открылся по твоему расписанию.");
      }
      return;
    }
    setCompleted(true);
    toast.success("Урок завершён. Следующий урок откроется по расписанию.");
  }

  useEffect(() => {
    if (
      !lesson ||
      !user ||
      lesson.day_number === 14 ||
      completed ||
      completingLesson ||
      blocks.length === 0 ||
      !blocks.filter(isBlockRequired).every((block) => viewedBlockIds.includes(block.id))
    ) {
      return;
    }
    void completeLesson();
    // completeLesson deliberately reads the current lesson and user from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, completed, lesson, user, viewedBlockIds]);

  useEffect(() => {
    if (
      !lesson ||
      !session?.access_token ||
      !feedbackRequired ||
      feedbackSubmitted ||
      typeof window === "undefined"
    )
      return;
    const refresh = () => void refreshFeedbackState();
    const interval = window.setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
    // refreshFeedbackState uses the current lesson and session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedbackRequired, feedbackSubmitted, lesson, session?.access_token]);

  useEffect(() => {
    if (
      !lesson ||
      !session?.access_token ||
      !submission ||
      (submission.status !== "pending" && submission.status !== "awaiting_mentor") ||
      typeof window === "undefined"
    )
      return;
    let disposed = false;
    let inFlight = false;
    const refreshSubmission = async () => {
      if (disposed || inFlight) return;
      inFlight = true;
      try {
        const latest = await getStudentHomeworkStatus({
          data: { accessToken: session.access_token, lessonId: lesson.id },
        });
        if (disposed || !latest) return;
        const updated = latest as Submission;
        setSubmission(updated);
        if (updated.status === "approved" && submission.status !== "approved") {
          await refreshFeedbackState();
          if (!completed) await completeLesson();
        }
      } catch {
        // Keep the submitted assignment visible; the next poll can retry.
      } finally {
        inFlight = false;
      }
    };
    const intervalId = window.setInterval(() => void refreshSubmission(), 10_000);
    window.addEventListener("focus", refreshSubmission);
    return () => {
      disposed = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshSubmission);
    };
    // Poll while the currently visible submission awaits mentor review.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completed, lesson, session?.access_token, submission]);

  useEffect(() => {
    if (!lesson || loading) return;
    const sqlHomework = blocks.find(
      (block) => block.block_type === "homework" && block.content.mode === "sql_sandbox",
    );
    const config = sqlHomework?.content.sandbox as SqlSandboxConfig | undefined;
    if (
      !sqlHomework ||
      !config ||
      viewedBlockIds.includes(sqlHomework.id) ||
      !getSqlSandboxProgress(
        config.tasks,
        sqlSandboxAttempts.filter((attempt) => attempt.block_id === sqlHomework.id),
      ).isComplete
    ) {
      return;
    }
    const completionKey = `${lesson.id}:${sqlHomework.id}`;
    if (sqlHomeworkCompletionAttemptsRef.current.has(completionKey)) return;
    sqlHomeworkCompletionAttemptsRef.current.add(completionKey);
    // Recover the homework block completion if every answer was saved but the
    // progress write was interrupted before the page was refreshed.
    void markBlocksCompleted([sqlHomework.id]);
    // markBlocksCompleted deliberately uses this render's loaded lesson/user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, lesson, loading, sqlSandboxAttempts, viewedBlockIds]);

  async function loadMessages(currentSubmission: Submission, requestId: number) {
    if (!session?.access_token) {
      const legacyMessages = await hydrateMessageAuthors(
        buildLegacyMessages(currentSubmission),
        currentSubmission,
      );
      if (requestId === lessonLoadRequestRef.current) setMessages(legacyMessages);
      return;
    }
    try {
      const data = await listHomeworkMessages({
        data: { accessToken: session.access_token, submissionId: currentSubmission.id },
      });
      if (requestId !== lessonLoadRequestRef.current) return;
      const loaded = (data as HomeworkMessage[]) ?? [];
      const nextMessages = loaded.length > 0 ? loaded : buildLegacyMessages(currentSubmission);
      const hydrated = await hydrateMessageAuthors(nextMessages, currentSubmission);
      if (requestId === lessonLoadRequestRef.current) setMessages(hydrated);
    } catch {
      const legacyMessages = await hydrateMessageAuthors(
        buildLegacyMessages(currentSubmission),
        currentSubmission,
      );
      if (requestId === lessonLoadRequestRef.current) setMessages(legacyMessages);
    }
  }

  async function hydrateMessageAuthors(
    rawMessages: HomeworkMessage[],
    currentSubmission: Submission,
  ) {
    const authorIds = Array.from(
      new Set(
        rawMessages.map((message) => message.author_id).filter((id): id is string => Boolean(id)),
      ),
    );
    const { data } = authorIds.length
      ? await supabase.from("profiles").select("id,full_name,avatar_url").in("id", authorIds)
      : { data: [] as ProfileMini[] };
    const authorMap = new Map(
      ((data ?? []) as ProfileMini[]).map((profile) => [
        profile.id,
        { full_name: profile.full_name, avatar_url: profile.avatar_url },
      ]),
    );
    const fallbackStudentName = (user?.user_metadata?.full_name as string | undefined) ?? "Ученик";

    return rawMessages.map((message) => ({
      ...message,
      author_name:
        (message.author_id ? authorMap.get(message.author_id)?.full_name : null) ??
        message.author_name ??
        (message.author_role === "student" ? fallbackStudentName : "Артур Мухайлов"),
      author_avatar_url:
        (message.author_id ? authorMap.get(message.author_id)?.avatar_url : null) ??
        message.author_avatar_url ??
        null,
    }));
  }

  function buildLegacyMessages(currentSubmission: Submission): HomeworkMessage[] {
    return [
      {
        id: `${currentSubmission.id}-student`,
        author_id: currentSubmission.user_id,
        author_role: "student",
        body: currentSubmission.content,
        attachments: [],
        created_at: currentSubmission.created_at,
      },
      ...(currentSubmission.feedback
        ? [
            {
              id: `${currentSubmission.id}-mentor`,
              author_id: currentSubmission.reviewed_by,
              author_role: "mentor" as const,
              body: currentSubmission.feedback,
              attachments: [],
              created_at: currentSubmission.reviewed_at ?? currentSubmission.created_at,
            },
          ]
        : []),
    ];
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    const incoming = Array.from(files);
    if (attachments.length + incoming.length > 3) {
      toast.error("Можно приложить максимум 3 файла");
      return;
    }
    const tooBig = incoming.find((file) => file.size > 1_500_000);
    if (tooBig) {
      toast.error(`Файл «${tooBig.name}» больше 1.5 МБ`);
      return;
    }
    const loaded = await Promise.all(incoming.map(readAttachment));
    setAttachments((prev) => [...prev, ...loaded]);
  }

  function readAttachment(file: File): Promise<Attachment> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve({
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          dataUrl: String(reader.result),
        });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function submitHomework() {
    if (!lesson || !user || !homeworkMessageHasContent(hwText)) return;
    if (!session?.access_token) {
      toast.error("Не удалось подтвердить сессию. Войди заново");
      return;
    }
    setSaving(true);
    try {
      const data = await submitHomeworkForCurrentUser({
        data: {
          accessToken: session.access_token,
          lessonId: lesson.id,
          submissionId: submission?.status === "rejected" ? submission.id : undefined,
          content: hwText.trim(),
          attachments,
        },
      });
      const savedSubmission = data as Submission;
      setSubmission(savedSubmission);
      setHwText(savedSubmission.content);
      setAttachments([]);
      await loadMessages(savedSubmission, lessonLoadRequestRef.current);
      const homeworkBlock = blocks.find((block) => block.block_type === "homework");
      if (homeworkBlock) await markBlocksCompleted([homeworkBlock.id]);
      toast.success("Домашка отправлена на проверку");
    } catch {
      toast.error("Не удалось отправить ДЗ");
    } finally {
      setSaving(false);
    }
  }

  async function saveSqlSandboxAttempt(
    block: LessonBlock,
    taskId: string,
    query: string,
  ): Promise<SqlSandboxResult> {
    if (!lesson || !user || !session?.access_token)
      throw new Error("Войди заново, чтобы сохранить прогресс SQL-задания.");
    const { result, passedAt, blockCompleted } = await submitSqlSandboxAttempt({
      data: { accessToken: session.access_token, blockId: block.id, taskId, query },
    });
    const row: SavedSqlSandboxAttempt = {
      block_id: block.id,
      task_id: taskId,
      query_text: query,
      passed: result.passed,
      result_columns: result.columns,
      result_rows: result.rows,
      feedback: result.message,
      passed_at: passedAt,
    };
    setSqlSandboxAttempts((current) => [
      ...current.filter(
        (attempt) => !(attempt.task_id === taskId && attempt.block_id === block.id),
      ),
      row,
    ]);
    if (blockCompleted) setViewedBlockIds((ids) => Array.from(new Set([...ids, block.id])));
    return result;
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-[var(--gradient-soft)]">
        <HolidayGarland />
        <div className="min-h-[calc(100vh-7rem)] px-6 flex items-center justify-center">
          <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center shadow-[var(--shadow-soft)]">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Загружаем урок</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Подготавливаем материалы и твой прогресс.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen">
        <HolidayGarland />
        <div className="min-h-[calc(100vh-7rem)] flex flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="max-w-md rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-soft)]">
            <h1 className="text-xl font-extrabold">Не удалось загрузить урок</h1>
            <p className="mt-2 text-muted-foreground">Проверь соединение и попробуй ещё раз.</p>
            <Button className="mt-6" onClick={() => void load()}>
              Повторить загрузку
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!lesson) {
    if (locked) {
      return (
        <div className="min-h-screen">
          <HolidayGarland />
          <div className="min-h-[calc(100vh-7rem)] flex flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="max-w-md rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-soft)]">
              <h1 className="text-xl font-extrabold">Урок пока закрыт</h1>
              <p className="mt-2 text-muted-foreground">
                {!courseStartAt
                  ? "Дата начала обучения пока не назначена. Уточни её у администратора."
                  : sequenceLocked
                    ? `Сначала заверши День ${previousLessonDay ?? dayNum - 1}, включая домашнее задание. Практика и итоговый тест открываются после прохождения предыдущих дней.`
                    : lessonOpensAt && new Date(lessonOpensAt).getTime() > Date.now()
                      ? dayNum === 1
                        ? `Ваше обучение ещё не началось. Первый урок откроется ${formatCourseDate(lessonOpensAt)}.`
                        : `Урок откроется ${formatCourseDate(lessonOpensAt)}.`
                      : "Урок пока недоступен. Попробуйте обновить страницу."}
              </p>
              <Button asChild variant="soft" className="mt-6">
                <Link to="/dashboard">Вернуться к урокам</Link>
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen">
        <HolidayGarland />
        <div className="min-h-[calc(100vh-7rem)] flex flex-col items-center justify-center gap-4">
          <p className="text-muted-foreground">Урок не найден</p>
          <Button asChild variant="soft">
            <Link to="/dashboard">В кабинет</Link>
          </Button>
        </div>
      </div>
    );
  }

  const prevDay = dayNum > 1 ? dayNum - 1 : null;
  const nextDay = dayNum < 14 ? dayNum + 1 : null;
  const requiredBlocks = blocks.filter(isBlockRequired);
  const viewedCount = requiredBlocks.filter((block) => viewedBlockIds.includes(block.id)).length;
  const lessonProgress =
    requiredBlocks.length > 0
      ? Math.round((viewedCount / requiredBlocks.length) * 100)
      : completed
        ? 100
        : 0;
  const homeworkBlock = blocks.find(
    (block) => block.block_type === "homework" && block.content.visible !== false,
  );
  const hasLegacyHomework = blocks.length === 0 && Boolean(lesson.homework_md.trim());
  const homeworkUnlocked =
    Boolean(homeworkBlock) &&
    blocks
      .filter(
        (block) =>
          block.position < (homeworkBlock?.position ?? Number.MAX_SAFE_INTEGER) &&
          isBlockRequired(block),
      )
      .every((block) => viewedBlockIds.includes(block.id));
  const homeworkCanBeSubmitted = homeworkBlock
    ? homeworkUnlocked
    : requiredBlocks.every((block) => viewedBlockIds.includes(block.id));
  const showHomework =
    (Boolean(homeworkBlock) && (homeworkUnlocked || Boolean(submission))) || hasLegacyHomework;
  const hasHomework = Boolean(homeworkBlock) || hasLegacyHomework;
  const isSqlSandboxHomework = homeworkBlock?.content.mode === "sql_sandbox";
  const showBottomCabinet = completed;
  const homeworkInstruction = homeworkBlock
    ? stringValue(homeworkBlock.content, "instruction")
    : lesson.homework_md;
  const completionTitle = stringValue(
    homeworkBlock?.content ?? {},
    "completionTitle",
    `День ${lesson.day_number} пройден`,
  );
  const completionText = stringValue(
    homeworkBlock?.content ?? {},
    "completionText",
    isSqlSandboxHomework
      ? "Все SQL-задания выполнены. Домашнее задание проверено автоматически, отправлять его наставнику не нужно."
      : "Домашнее задание отправлено на проверку. Следующий урок откроется по расписанию, независимо от проверки ДЗ.",
  );
  const completionVariant = stringValue(
    homeworkBlock?.content ?? {},
    "completionVariant",
    "success",
  ).replace("character_", "") as LessonGuideVariant;
  const completionVisible = homeworkBlock?.content.completionVisible !== false;
  const homeworkPending = submission?.status === "pending";
  const completionCardVisible =
    (completed || (feedbackRequired && feedbackAvailable)) &&
    lesson.day_number !== 14 &&
    completionVisible &&
    submission?.status !== "rejected";
  const displayedCompletionTitle = homeworkPending
    ? `День ${lesson.day_number} пройден`
    : completionTitle;
  const displayedCompletionText = homeworkPending
    ? "Урок завершён, домашнее задание ждёт проверки. Следующий урок откроется по расписанию."
    : feedbackRequired && !feedbackSubmitted
      ? "Все обязательные шаги пройдены. Оставь отзыв ниже, чтобы завершить урок и перейти дальше."
      : submission && submission.status !== "approved"
        ? completionText
        : lesson.day_number === 1
          ? "Первый день готов. Ты разобрался, зачем нужно тестирование, чем ожидаемый результат отличается от фактического и какую роль QA играет в команде. В следующем уроке посмотрим, кто ещё работает над продуктом и как специалисты взаимодействуют друг с другом."
          : `Ты завершил урок «${lesson.title}». Все обязательные шаги сохранены, а следующий урок откроется по расписанию.`;
  const displayedCompletionVariant = homeworkPending ? "pending" : completionVariant;

  return (
    <div className="min-h-screen bg-[var(--gradient-soft)]">
      <header className="border-b border-border bg-background/70 backdrop-blur-md">
        <div className="container-page h-16 flex items-center justify-between">
          <BackToDashboardButton onClick={returnToDashboard} />
          <div className="flex items-center gap-4">
            {!(lesson.day_number === 14 && finalQuizActive) && <NotificationBell />}
            <div className="text-sm text-muted-foreground">День {lesson.day_number} из 14</div>
          </div>
        </div>
      </header>
      <HolidayGarland />

      <main className="container-page py-10">
        <div className="mx-auto max-w-4xl space-y-8">
          <div>
            <Badge variant="secondary" className="mb-3">
              День {lesson.day_number}
            </Badge>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">{lesson.title}</h1>
            <p className="mt-3 text-lg text-muted-foreground">{lesson.description}</p>
            <div className="mt-5 max-w-xl">
              <div className="mb-2 flex justify-between text-sm">
                <span className="font-semibold">Прогресс урока</span>
                <span className="text-muted-foreground">{lessonProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${lessonProgress}%` }}
                />
              </div>
            </div>
          </div>

          {blocks.length === 0 && lesson.video_url && (
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
              <div className="aspect-video bg-muted">
                <iframe
                  src={lesson.video_url}
                  className="h-full w-full"
                  allow="autoplay; encrypted-media"
                  allowFullScreen
                  title="Дополнительное видео"
                />
              </div>
            </div>
          )}

          <InteractiveLesson
            blocks={
              submission
                ? blocks.filter(
                    (block) =>
                      !(
                        block.block_type === "guide" &&
                        stringValue(block.content, "title").toLowerCase().includes("почти готов")
                      ),
                  )
                : blocks
            }
            completedBlockIds={new Set(viewedBlockIds)}
            savedQuestionAnswers={savedQuestionAnswers}
            onBlocksCompleted={markBlocksCompleted}
            onQuestionAnswered={canPreviewAllLessons ? undefined : saveQuestionAnswer}
            legacyContent={lesson.content_md}
            lessonDay={lesson.day_number}
            lessonTitle={lesson.title}
            previousDay={prevDay || undefined}
            renderHomework={(block) =>
              showHomework && block.id === homeworkBlock?.id ? (
                block.content.mode === "sql_sandbox" && block.content.sandbox ? (
                  <SqlSandboxHomework
                    title={stringValue(block.content, "title", "SQL-практика")}
                    instruction={homeworkInstruction}
                    successMessage={stringValue(
                      block.content,
                      "sqlSandboxCompletionMessage",
                      "Все задания выполнены. Молодец!",
                    )}
                    config={block.content.sandbox as SqlSandboxConfig}
                    attempts={sqlSandboxAttempts.filter((attempt) => attempt.block_id === block.id)}
                    onAttemptSaved={(taskId, query) => saveSqlSandboxAttempt(block, taskId, query)}
                  />
                ) : (
                  <HomeworkSubmissionCard
                    title={stringValue(block.content, "title", "Домашнее задание")}
                    instruction={homeworkInstruction}
                    submission={submission}
                    messages={messages}
                    hwText={hwText}
                    setHwText={setHwText}
                    attachments={attachments}
                    onFiles={handleFiles}
                    onRemoveAttachment={(index) =>
                      setAttachments((previous) =>
                        previous.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                    onSubmit={submitHomework}
                    saving={saving}
                    canSubmit={homeworkCanBeSubmitted}
                  />
                )
              ) : null
            }
            renderFinalQuiz={(block) =>
              lesson.day_number === 14 && session?.access_token ? (
                <FinalQuiz
                  accessToken={session.access_token}
                  exitRequest={finalQuizExitRequest}
                  onActiveChange={setFinalQuizActive}
                  onPassed={() => {
                    void markBlocksCompleted([block.id]).then(() => {
                      void refreshFeedbackState();
                      void refreshCourseFeedbackState();
                    });
                    setFinalQuizPassed(true);
                    setCompleted(true);
                  }}
                  onExitComplete={() => {
                    const destination = finalQuizExitDestination;
                    setFinalQuizExitDestination(null);
                    if (typeof destination === "number") {
                      navigate({ to: "/lessons/$day", params: { day: String(destination) } });
                      return;
                    }
                    navigate({ to: "/dashboard" });
                  }}
                />
              ) : null
            }
          />

          {lesson.day_number !== 14 && showHomework && !homeworkBlock ? (
            <HomeworkSubmissionCard
              title="Домашнее задание"
              instruction={homeworkInstruction}
              submission={submission}
              messages={messages}
              hwText={hwText}
              setHwText={setHwText}
              attachments={attachments}
              onFiles={handleFiles}
              onRemoveAttachment={(index) =>
                setAttachments((previous) => previous.filter((_, itemIndex) => itemIndex !== index))
              }
              onSubmit={submitHomework}
              saving={saving}
              canSubmit={homeworkCanBeSubmitted}
            />
          ) : null}

          {completionCardVisible && (
            <section
              className={`rounded-2xl p-5 shadow-[var(--shadow-soft)] md:p-7 ${homeworkPending ? "border border-primary/20 bg-primary-soft/30" : "border border-emerald-200 bg-emerald-50"}`}
            >
              <LessonGuide
                variant={displayedCompletionVariant}
                title={displayedCompletionTitle}
                text={displayedCompletionText}
              />
            </section>
          )}

          {lesson.day_number === 14 && finalQuizPassed && !canPreviewAllLessons && (
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-[var(--shadow-soft)] md:p-7">
              <LessonGuide
                variant="success"
                title="Поздравляем с итоговым тестом!"
                text="Ты прошёл итоговую проверку. Расскажи теперь, как тебе курс целиком."
              />
            </section>
          )}

          {courseFeedbackEnabled && courseFeedbackAvailable && !canPreviewAllLessons && (
            <section
              id="course-feedback"
              className="rounded-2xl border border-primary/20 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-7"
            >
              <div className="mb-5">
                <h2 className="text-xl font-extrabold">Поделись впечатлением о курсе</h2>
                <p className="mt-2 text-muted-foreground">
                  Этот отдельный опрос — о курсе целиком, а не об одном уроке.
                </p>
                {courseFeedbackRequired ? (
                  <p className="mt-2 text-sm font-medium text-primary">
                    Опрос обязателен для завершения курса и получения сертификата.
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Опрос необязателен и не влияет на завершение курса.
                  </p>
                )}
              </div>
              <div className="space-y-6">
                {courseFeedbackQuestions.map((question) => (
                  <fieldset key={question.id} className="space-y-2">
                    <legend className="text-sm font-semibold">
                      {question.label}
                      {question.required ? " *" : ""}
                    </legend>
                    {question.type === "rating" ? (
                      <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                        {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => (
                          <button
                            key={score}
                            type="button"
                            aria-label={`${score} из 10`}
                            aria-pressed={courseFeedbackAnswers[question.id] === score}
                            onClick={() =>
                              setCourseFeedbackAnswers((answers) => ({
                                ...answers,
                                [question.id]: score,
                              }))
                            }
                            className={`rounded-xl border px-2 py-3 text-sm font-bold ${courseFeedbackAnswers[question.id] === score ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary"}`}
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
                            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft/30"
                          >
                            <input
                              type="radio"
                              name={`course-feedback-${question.id}`}
                              value={option.value}
                              checked={courseFeedbackAnswers[question.id] === option.value}
                              onChange={() =>
                                setCourseFeedbackAnswers((answers) => ({
                                  ...answers,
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
                        maxLength={3000}
                        value={String(courseFeedbackAnswers[question.id] ?? "")}
                        onChange={(event) =>
                          setCourseFeedbackAnswers((answers) => ({
                            ...answers,
                            [question.id]: event.target.value,
                          }))
                        }
                        placeholder="Напиши ответ…"
                      />
                    )}
                  </fieldset>
                ))}
                <Button
                  size="lg"
                  disabled={sendingCourseFeedback}
                  onClick={() => void sendCourseFeedback()}
                >
                  {sendingCourseFeedback ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Отправить отзыв о курсе
                </Button>
              </div>
            </section>
          )}

          {courseFeedbackSubmitted && !courseFeedbackRequired && !canPreviewAllLessons && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              Спасибо! Итоговый отзыв о курсе сохранён.
            </p>
          )}

          {feedbackEnabled &&
            !feedbackSubmitted &&
            feedbackAvailable &&
            (completed || feedbackRequired) &&
            !canPreviewAllLessons && (
              <section
                id="lesson-feedback"
                className="rounded-2xl border border-primary/20 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-7"
              >
                <div className="mb-5">
                  <h2 className="text-xl font-extrabold">Помоги сделать курс лучше</h2>
                  <p className="mt-2 text-muted-foreground">
                    Расскажи, как тебе этот урок. Это займёт пару минут и поможет нам улучшить
                    обучение.
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Звёздочка (*) рядом с вопросом означает, что ответ обязателен.
                  </p>
                  {!feedbackRequired && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Опрос необязателен и не влияет на переход к следующим урокам.
                    </p>
                  )}
                </div>
                <div className="space-y-6">
                  {feedbackQuestions.map((question) => (
                    <fieldset key={question.id} className="space-y-2">
                      <legend className="text-sm font-semibold">
                        {question.label}
                        {question.required ? " *" : ""}
                      </legend>
                      {question.type === "rating" ? (
                        <>
                          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                            {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => (
                              <button
                                key={score}
                                type="button"
                                aria-label={`${score} из 10`}
                                aria-describedby={`feedback-rating-help-${question.id}`}
                                aria-pressed={feedbackAnswers[question.id] === score}
                                onClick={() =>
                                  setFeedbackAnswers((answers) => ({
                                    ...answers,
                                    [question.id]: score,
                                  }))
                                }
                                className={`relative flex min-h-16 items-center justify-center rounded-xl border transition-colors ${feedbackAnswers[question.id] === score ? "border-amber-400 bg-amber-50 text-amber-600" : "border-border bg-background text-muted-foreground hover:border-amber-300 hover:text-amber-500"}`}
                              >
                                <Star
                                  className={`h-10 w-10 ${Number(feedbackAnswers[question.id] ?? 0) >= score ? "fill-current" : ""}`}
                                  aria-hidden="true"
                                />
                                <span
                                  className={`absolute text-xs font-bold leading-none ${Number(feedbackAnswers[question.id] ?? 0) >= score ? "text-white" : "text-current"}`}
                                  aria-hidden="true"
                                >
                                  {score}
                                </span>
                              </button>
                            ))}
                          </div>
                          <p
                            id={`feedback-rating-help-${question.id}`}
                            className="text-xs text-muted-foreground"
                          >
                            Оцени урок по шкале от 1 до 10. 1 означает «совсем не понравилось», 10
                            означает «очень понравилось».
                          </p>
                        </>
                      ) : question.type === "radio" ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {(question.options ?? []).map((option) => (
                            <label
                              key={option.value}
                              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft/30"
                            >
                              <input
                                type="radio"
                                name={`feedback-${question.id}`}
                                value={option.value}
                                checked={feedbackAnswers[question.id] === option.value}
                                onChange={() =>
                                  setFeedbackAnswers((answers) => ({
                                    ...answers,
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
                          maxLength={3000}
                          value={String(feedbackAnswers[question.id] ?? "")}
                          onChange={(event) =>
                            setFeedbackAnswers((answers) => ({
                              ...answers,
                              [question.id]: event.target.value,
                            }))
                          }
                          placeholder="Напиши ответ…"
                        />
                      )}
                    </fieldset>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    <Button
                      size="lg"
                      disabled={sendingFeedback || skippingFeedback}
                      onClick={() => void sendFeedback()}
                    >
                      {sendingFeedback ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Отправить отзыв
                    </Button>
                    {feedbackSkipAllowed && (
                      <Button
                        size="lg"
                        variant="outline"
                        disabled={sendingFeedback || skippingFeedback}
                        onClick={() => void skipFeedback()}
                      >
                        {skippingFeedback && <Loader2 className="h-4 w-4 animate-spin" />}
                        Пропустить опрос
                      </Button>
                    )}
                  </div>
                </div>
              </section>
            )}
        </div>
      </main>

      {!canPreviewAllLessons &&
        !loading &&
        lesson &&
        lesson.day_number === dayNum &&
        lesson.day_number <= availableDay &&
        session?.access_token &&
        user?.id && (
          <ArchieChat
            key={`${lesson.id}:${user.id}`}
            accessToken={session.access_token}
            lessonId={lesson.id}
            studentId={user.id}
            lessonCompleted={completed}
            progressSignature={`${completed}:${viewedBlockIds.join(",")}:${submission?.id ?? ""}:${submission?.status ?? ""}:${submission?.reviewed_at ?? ""}:${sqlSandboxAttempts
              .filter((attempt) => attempt.passed)
              .map((attempt) => `${attempt.block_id}:${attempt.task_id}`)
              .join(",")}`}
          />
        )}

      <footer className="container-page pb-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            {showBottomCabinet && <BackToDashboardButton onClick={returnToDashboard} />}
            {completed && prevDay ? (
              dayNum === 14 ? (
                <LessonNavigationButton
                  tone="previous"
                  onClick={() =>
                    finalQuizActive
                      ? leaveFinalQuiz(prevDay)
                      : navigate({ to: "/lessons/$day", params: { day: String(prevDay) } })
                  }
                >
                  <ArrowLeft className="h-4 w-4" /> День {prevDay}
                </LessonNavigationButton>
              ) : (
                <LessonNavigationButton tone="previous" asChild>
                  <Link to="/lessons/$day" params={{ day: String(prevDay) }}>
                    <ArrowLeft className="h-4 w-4" /> День {prevDay}
                  </Link>
                </LessonNavigationButton>
              )
            ) : null}
          </div>

          {nextDay && nextDay <= availableDay ? (
            completed ? (
              <LessonNavigationButton tone="next" asChild className="self-start sm:self-auto">
                <Link to="/lessons/$day" params={{ day: String(nextDay) }}>
                  День {nextDay} <ArrowRight className="h-4 w-4" />
                </Link>
              </LessonNavigationButton>
            ) : null
          ) : nextDay && completed && courseStartAt ? (
            <span className="text-sm text-muted-foreground">
              День {nextDay} откроется{" "}
              {formatCourseDate(
                new Date(Date.parse(courseStartAt) + (nextDay - 1) * 86_400_000).toISOString(),
              )}
            </span>
          ) : completed &&
            finalQuizPassed &&
            (!courseFeedbackRequired || courseFeedbackSubmitted) ? (
            <LessonNavigationButton
              tone="next"
              className="self-start sm:self-auto"
              onClick={returnToDashboard}
            >
              Завершить курс <CheckCircle2 className="h-4 w-4" />
            </LessonNavigationButton>
          ) : completed && finalQuizPassed && courseFeedbackRequired ? (
            <span className="text-sm text-muted-foreground">
              Чтобы завершить курс, заполни итоговый опрос после Дня 14.
            </span>
          ) : null}
        </div>
      </footer>
    </div>
  );
}

function HomeworkSubmissionCard({
  title,
  instruction,
  submission,
  messages,
  hwText,
  setHwText,
  attachments,
  onFiles,
  onRemoveAttachment,
  onSubmit,
  saving,
  canSubmit,
}: {
  title: string;
  instruction: string;
  submission: Submission | null;
  messages: HomeworkMessage[];
  hwText: string;
  setHwText: (value: string) => void;
  attachments: Attachment[];
  onFiles: (files: FileList | null) => void;
  onRemoveAttachment: (index: number) => void;
  onSubmit: () => void;
  saving: boolean;
  canSubmit: boolean;
}) {
  return (
    <section
      id="homework"
      className="scroll-mt-24 rounded-2xl border border-border bg-card p-7 shadow-[var(--shadow-soft)]"
    >
      <div className="mb-3 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <ClipboardCheck className="h-5 w-5" />
        </div>
        <h2 className="text-xl font-extrabold">{title}</h2>
      </div>
      <div className="text-muted-foreground">
        <LessonRichContent content={instruction} />
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        {!canSubmit
          ? "Сначала завершите обязательные шаги урока — после этого можно отправить домашнее задание."
          : submission
            ? "Последняя отправка сохранена."
            : "Домашнее задание ещё не отправлено."}
      </p>

      {submission ? (
        <div className="mt-6 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Статус:</span>
            <Badge
              variant={
                submission.status === "approved"
                  ? "default"
                  : submission.status === "rejected"
                    ? "destructive"
                    : "secondary"
              }
            >
              {submission.status === "approved"
                ? "Принято"
                : submission.status === "rejected"
                  ? "На доработку"
                  : submission.status === "awaiting_mentor"
                    ? "Ждёт ответа наставника"
                    : "На проверке"}
            </Badge>
          </div>
          <MessageHistory messages={messages} />
          {submission.status === "rejected" && (
            <div className="space-y-5 pt-2">
              <HomeworkMessageEditor
                label="Доработанный ответ ученика"
                placeholder="Напиши доработанный ответ..."
                value={hwText}
                onChange={setHwText}
              />
              <AttachmentPicker
                attachments={attachments}
                onFiles={onFiles}
                onRemove={onRemoveAttachment}
              />
              <Button
                variant="hero"
                onClick={onSubmit}
                disabled={!canSubmit || !homeworkMessageHasContent(hwText) || saving}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Отправить доработку
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          <HomeworkMessageEditor
            label="Ответ ученика"
            placeholder="Твой ответ... Выдели фрагмент и нажми B или I, чтобы его оформить."
            value={hwText}
            onChange={setHwText}
          />
          <AttachmentPicker
            attachments={attachments}
            onFiles={onFiles}
            onRemove={onRemoveAttachment}
          />
          <Button
            variant="hero"
            onClick={onSubmit}
            disabled={!canSubmit || !homeworkMessageHasContent(hwText) || saving}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Отправить на проверку
          </Button>
        </div>
      )}
    </section>
  );
}

function AttachmentPicker({
  attachments,
  onFiles,
  onRemove,
}: {
  attachments: Attachment[];
  onFiles: (files: FileList | null) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="space-y-2">
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted">
        <Paperclip className="h-4 w-4" />
        Приложить файл
        <input
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            void onFiles(event.target.files);
            event.currentTarget.value = "";
          }}
        />
      </label>
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((file, index) => (
            <span
              key={`${file.name}-${index}`}
              className="inline-flex max-w-full items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs"
            >
              <Paperclip className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => onRemove(index)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">До 3 файлов, каждый до 1.5 МБ.</p>
    </div>
  );
}

function MessageHistory({ messages }: { messages: HomeworkMessage[] }) {
  if (messages.length === 0) return null;
  return (
    <div className="space-y-3">
      <div className="text-sm font-semibold">История переписки</div>
      {messages.map((message) => (
        <div
          key={message.id}
          className={`rounded-xl border p-4 text-sm ${
            message.author_role === "mentor"
              ? "border-primary/20 bg-primary-soft"
              : "border-border bg-muted"
          }`}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex min-w-0 items-center gap-2">
              <Avatar className="h-8 w-8 shrink-0 border border-background bg-background">
                {message.author_avatar_url && (
                  <AvatarImage
                    src={message.author_avatar_url}
                    alt={
                      message.author_name ||
                      (message.author_role === "mentor" ? "Наставник" : "Ученик")
                    }
                    className="object-cover"
                  />
                )}
                <AvatarFallback className="text-[11px] font-semibold">
                  {getInitials(
                    message.author_name ||
                      (message.author_role === "mentor" ? "Наставник" : "Ученик"),
                  )}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 font-semibold text-foreground">
                {message.author_name || (message.author_role === "mentor" ? "Наставник" : "Ученик")}{" "}
                ({message.author_role === "mentor" ? "наставник" : "ученик"})
              </span>
            </div>
            <span>{new Date(message.created_at).toLocaleString("ru-RU")}</span>
          </div>
          {message.body && <LessonRichContent content={message.body} />}
          {message.attachments?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {message.attachments.map((file, index) => (
                <a
                  key={`${file.name}-${index}`}
                  href={file.url ?? file.dataUrl}
                  download={file.name}
                  className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium hover:bg-muted"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{file.name}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}
