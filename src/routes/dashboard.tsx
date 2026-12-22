import { createFileRoute, useNavigate, Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  PlayCircle,
  Flame,
  ArrowRight,
  RotateCcw,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  XCircle,
  Lock,
  Award,
  HeartHandshake,
  ExternalLink,
  ShieldCheck,
  TriangleAlert,
  Video,
  QrCode,
  Users,
  ClipboardCheck,
  Bug,
  Layers,
  Sparkles,
  Globe,
  Search,
  Code2,
  Database,
  Briefcase,
  FileText,
  Target,
  ChevronDown,
  Home,
  Hourglass,
  MessageCircle,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BrandLogo } from "@/components/brand-logo";
import { CompletionConfetti } from "@/components/completion-confetti";
import { NotificationBell } from "@/components/notification-bell";
import { HolidayGarland } from "@/components/holiday-garland";
import archieWelcome from "@/assets/archie-welcome-laptop.png";
import mentorPhoto from "@/assets/mentor-mukhailov.jpg";
import { ArchieChat } from "@/components/archie-chat";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import { supabase } from "@/integrations/supabase/client";
import { ensureCurrentUserCertificate } from "@/server/certificates.functions";
import { getStudentDashboardData } from "@/server/dashboard.functions";
import { submitStudentPaymentRequest } from "@/server/student-payment.functions";
import { applyFinalQuizCompletion } from "@/lib/course-completion";
import { getAcceptedSqlHomeworkLessonIds } from "@/lib/homework-status";
import { openCoursePaymentEventName } from "@/lib/notification-navigation";
import { listPublishedMeetings } from "@/server/meetings.functions";
import { StudentMeetingPortal } from "@/components/student-meeting-portal";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCourseDate, lessonOpensAt } from "@/lib/course-schedule";
import { formatMoscowDateTime } from "@/lib/moscow-time";
import type { HomeworkSnapshot } from "@/lib/course-homework";
import { trackVkGoal } from "@/lib/vk-pixel";

export const Route = createFileRoute("/dashboard")({
  component: Dashboard,
});

const REGISTRATION_CREDENTIALS_HANDOFF_KEY = "qastart:registration-credentials:pending";

type Lesson = {
  id: string;
  day_number: number;
  title: string;
  description: string;
  homework_md: string | null;
};
type HomeworkStatus = "approved" | "pending" | "rejected";
type Certificate = {
  certificate_number: string;
  verification_code: string;
  course_title: string;
  issued_at: string;
  mentor_name: string;
  revoked_at: string | null;
};
type Profile = { full_name: string | null; avatar_url: string | null };
type Meeting = Awaited<ReturnType<typeof listPublishedMeetings>>[number];

const lessonPresentation = [
  { icon: BookOpen, desc: "Знакомство с профессией QA и базовыми понятиями" },
  { icon: Users, desc: "Роли в команде, взаимодействие участников и место QA" },
  { icon: ClipboardCheck, desc: "Учимся описывать проверки понятно" },
  { icon: Bug, desc: "Дефекты, Severity, Priority и понятный баг-репорт" },
  { icon: Layers, desc: "Functional, Smoke, Regression, Integration и UI" },
  { icon: Sparkles, desc: "Классы эквивалентности, граничные значения" },
  { icon: Globe, desc: "Как устроены приложения изнутри" },
  { icon: Search, desc: "Elements, Console, Network и разбор запросов" },
  { icon: Code2, desc: "REST, JSON, методы запросов и HTTP status codes" },
  { icon: PlayCircle, desc: "Params, Headers, Body, переменные и практика API" },
  { icon: Database, desc: "SELECT, WHERE, ORDER BY, JOIN и проверка данных" },
  { icon: Briefcase, desc: "Waterfall, Agile, Scrum, Kanban: как устроены и чем отличаются" },
  { icon: FileText, desc: "Получаем реальную QA-задачу и тестируем на учебном стенде" },
  { icon: Target, desc: "Финальная проверка знаний по всему курсу" },
];

function formatMeetingDate(value: string | null) {
  return formatMoscowDateTime(value, "Дата согласовывается");
}

const MEETING_SOON_WINDOW_MS = 30 * 60 * 1000;
const MEETING_DURATION_MS = 60 * 60 * 1000;

function getMeetingStatus(meeting: Meeting, now: number) {
  if (meeting.recording_url) {
    return {
      label: "Запись доступна",
      className: "bg-emerald-100 text-emerald-800",
      icon: Video,
    };
  }
  if (!meeting.starts_at) {
    return {
      label: "Дата согласовывается",
      className: "bg-muted text-muted-foreground",
      icon: CalendarDays,
    };
  }

  const startsAt = Date.parse(meeting.starts_at);
  if (!Number.isFinite(startsAt)) {
    return {
      label: "Дата согласовывается",
      className: "bg-muted text-muted-foreground",
      icon: CalendarDays,
    };
  }

  const untilStart = startsAt - now;
  if (untilStart > MEETING_SOON_WINDOW_MS) {
    return { label: "Предстоит", className: "bg-primary-soft text-primary", icon: CalendarDays };
  }
  if (untilStart > 0) {
    return { label: "Скоро начнётся", className: "bg-amber-100 text-amber-800", icon: Clock3 };
  }
  if (untilStart >= -MEETING_DURATION_MS) {
    return { label: "Встреча уже идёт", className: "bg-emerald-100 text-emerald-800", icon: Video };
  }
  return {
    label: "Встреча завершилась",
    className: "bg-muted text-muted-foreground",
    icon: CheckCircle2,
  };
}

function Dashboard() {
  const { user, session, loading, signOut, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [homeworkStatusByLessonId, setHomeworkStatusByLessonId] = useState<
    Record<string, HomeworkStatus>
  >({});
  const [hwApproved, setHwApproved] = useState(0);
  const [courseStartAt, setCourseStartAt] = useState<string | null>(null);
  const [availableDay, setAvailableDay] = useState(0);
  const [homeworkSnapshots, setHomeworkSnapshots] = useState<HomeworkSnapshot[]>([]);
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [meetingNow, setMeetingNow] = useState(() => Date.now());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [enrollment, setEnrollment] = useState<{
    kind: string | null;
    status: string | null;
    accessUntil: string | null;
  }>({ kind: null, status: null, accessUntil: null });
  const [coursePriceKopecks, setCoursePriceKopecks] = useState(500000);
  const [courseDiscountKopecks, setCourseDiscountKopecks] = useState(0);
  const [courseTotalKopecks, setCourseTotalKopecks] = useState(500000);
  const [coursePromoCode, setCoursePromoCode] = useState<string | null>(null);
  const [purchaseDialogOpen, setPurchaseDialogOpen] = useState(false);
  const [registrationDialogOpen, setRegistrationDialogOpen] = useState(false);
  const [registrationCredentials, setRegistrationCredentials] = useState<{
    login: string;
    password: string;
    email: string;
  } | null>(null);
  const [paymentRequestPending, setPaymentRequestPending] = useState(false);
  const [paymentRequestConfirmed, setPaymentRequestConfirmed] = useState(false);
  const [paymentRequestRejected, setPaymentRequestRejected] = useState(false);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const autoPurchaseShownRef = useRef(false);
  const [dataLoading, setDataLoading] = useState(true);
  const loadedUserIdRef = useRef<string | null>(null);
  const [dashboardRefreshTick, setDashboardRefreshTick] = useState(0);

  useEffect(() => {
    try {
      const rawCredentials = window.sessionStorage.getItem(REGISTRATION_CREDENTIALS_HANDOFF_KEY);
      if (!rawCredentials) return;
      window.sessionStorage.removeItem(REGISTRATION_CREDENTIALS_HANDOFF_KEY);
      const parsed = JSON.parse(rawCredentials) as Partial<{
        login: string;
        password: string;
        email: string;
      }>;
      if (!parsed.login || !parsed.password || !parsed.email) return;
      setRegistrationCredentials({
        login: parsed.login,
        password: parsed.password,
        email: parsed.email,
      });
      setRegistrationDialogOpen(true);
    } catch {
      window.sessionStorage.removeItem(REGISTRATION_CREDENTIALS_HANDOFF_KEY);
    }
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => setMeetingNow(Date.now()), 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useAutoRefresh(() => setDashboardRefreshTick((tick) => tick + 1), {
    enabled: Boolean(user) && !loading && !dataLoading && location.pathname === "/dashboard",
  });

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [user, loading, navigate]);

  // The dashboard route can stay mounted while navigating to a lesson and
  // back. Invalidate the cache when leaving it so completed lessons and
  // homework statuses are fetched again on return.
  useEffect(() => {
    if (location.pathname !== "/dashboard") loadedUserIdRef.current = null;
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;
    if (location.pathname !== "/dashboard") return;
    if (loadedUserIdRef.current === user.id && dashboardRefreshTick === 0) return;
    let cancelled = false;
    if (loadedUserIdRef.current !== user.id) setDataLoading(true);
    void (async () => {
      try {
        const [dashboardData, meetingResult] = await Promise.all([
          session?.access_token
            ? getStudentDashboardData({ data: { accessToken: session.access_token } })
            : Promise.reject(new Error("Не удалось проверить сессию")),
          session?.access_token
            ? listPublishedMeetings({ data: { accessToken: session.access_token } })
                .then((meetings) => ({ meetings, error: null }))
                .catch((error: unknown) => ({ meetings: [], error }))
            : Promise.resolve({ meetings: [], error: null }),
        ]);
        const loadedLessons = dashboardData.lessons as Lesson[];
        const finalLessonId = loadedLessons.find((lesson) => lesson.day_number === 14)?.id;
        const loadedCompleted = applyFinalQuizCompletion(
          dashboardData.progress.map((p) => p.lesson_id as string),
          finalLessonId,
          dashboardData.finalQuizPassed,
        );
        let loadedCertificate = (dashboardData.certificate ?? null) as Certificate | null;

        if (
          !loadedCertificate &&
          session?.access_token &&
          loadedLessons.length > 0 &&
          loadedCompleted.size >= loadedLessons.length
        ) {
          loadedCertificate = (await ensureCurrentUserCertificate({
            data: { accessToken: session.access_token },
          })) as Certificate | null;
        }

        if (cancelled) return;
        setLessons(loadedLessons);
        setCourseStartAt(dashboardData.courseStartAt);
        setAvailableDay(isAdmin ? 14 : (dashboardData.availableDay ?? dashboardData.currentDay));
        setHomeworkSnapshots(dashboardData.homeworkSnapshots);
        setCompletedIds(loadedCompleted);
        const latestHomeworkStatus: Record<string, HomeworkStatus> = {};
        for (const submission of dashboardData.homework ?? []) {
          if (latestHomeworkStatus[submission.lesson_id as string]) continue;
          const status =
            submission.status === "approved"
              ? "approved"
              : submission.status === "rejected"
                ? "rejected"
                : "pending";
          latestHomeworkStatus[submission.lesson_id as string] = status;
        }
        for (const lessonId of getAcceptedSqlHomeworkLessonIds(
          dashboardData.homeworkBlocks as Array<{
            id: string;
            lesson_id: string;
            content: Record<string, unknown>;
          }>,
          dashboardData.sqlSandboxAttempts as Array<{
            block_id: string;
            lesson_id: string;
            task_id: string;
            passed: boolean;
          }>,
        )) {
          latestHomeworkStatus[lessonId] = "approved";
        }
        setHomeworkStatusByLessonId(latestHomeworkStatus);
        setHwApproved(
          Object.values(latestHomeworkStatus).filter((status) => status === "approved").length,
        );
        setCertificate(loadedCertificate);
        if (meetingResult.error) {
          // Meetings are supplementary dashboard data. A temporary failure must not hide lessons.
          console.error("Не удалось загрузить встречи", meetingResult.error);
        }
        setMeetings(meetingResult.meetings as Meeting[]);
        setProfile((dashboardData.profile ?? null) as Profile | null);
        setEnrollment({
          kind: dashboardData.enrollmentKind ?? null,
          status: dashboardData.enrollmentStatus ?? null,
          accessUntil: dashboardData.accessUntil ?? null,
        });
        setCoursePriceKopecks(dashboardData.coursePriceKopecks ?? 500000);
        setCourseDiscountKopecks(dashboardData.courseDiscountKopecks ?? 0);
        setCourseTotalKopecks(
          dashboardData.courseTotalKopecks ?? dashboardData.coursePriceKopecks ?? 500000,
        );
        setCoursePromoCode(dashboardData.coursePromoCode ?? null);
        const paymentRequestStatus = (dashboardData.paymentRequest as { status?: string } | null)
          ?.status;
        setPaymentRequestPending(paymentRequestStatus === "awaiting_confirmation");
        setPaymentRequestConfirmed(paymentRequestStatus === "confirmed");
        setPaymentRequestRejected(paymentRequestStatus === "rejected");
        loadedUserIdRef.current = user.id;
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Refreshing a Supabase token must not remount the student's dashboard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, location.pathname, dashboardRefreshTick]);

  useEffect(() => {
    if (!user?.id || isAdmin) return;

    const channel = supabase
      .channel(`student-dashboard-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_user_id=eq.${user.id}`,
        },
        (payload) => {
          if ((payload.new as { type?: string }).type !== "course_payment_confirmed") return;

          setPaymentRequestPending(false);
          setPaymentRequestConfirmed(true);
          setPaymentRequestRejected(false);
          toast.success("Оплата подтверждена — полный курс открыт.");
          setDashboardRefreshTick((tick) => tick + 1);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAdmin, user?.id]);

  useEffect(() => {
    if (dataLoading || location.pathname !== "/dashboard") return;
    const openPurchaseDialogFromHash = () => {
      if (window.location.hash === "#full-course") setPurchaseDialogOpen(true);
    };
    const openPurchaseDialogFromNotification = () => {
      setPurchaseDialogOpen(true);
      if (!session?.access_token) return;
      void getStudentDashboardData({ data: { accessToken: session.access_token } })
        .then((dashboardData) => {
          const paymentRequestStatus = (dashboardData.paymentRequest as { status?: string } | null)
            ?.status;
          setPaymentRequestPending(paymentRequestStatus === "awaiting_confirmation");
          setPaymentRequestConfirmed(paymentRequestStatus === "confirmed");
          setPaymentRequestRejected(paymentRequestStatus === "rejected");
        })
        .catch((error: unknown) => console.error("Не удалось обновить статус оплаты", error));
    };
    openPurchaseDialogFromHash();
    window.addEventListener("hashchange", openPurchaseDialogFromHash);
    window.addEventListener(openCoursePaymentEventName, openPurchaseDialogFromNotification);
    return () => {
      window.removeEventListener("hashchange", openPurchaseDialogFromHash);
      window.removeEventListener(openCoursePaymentEventName, openPurchaseDialogFromNotification);
    };
  }, [dataLoading, location.pathname, session?.access_token]);

  useEffect(() => {
    if (loading || dataLoading || !user || isAdmin || autoPurchaseShownRef.current) return;
    if (enrollment.kind !== "trial" || enrollment.status !== "trial") return;
    const firstLessonId = lessons.find((lesson) => lesson.day_number === 1)?.id;
    if (!firstLessonId || !completedIds.has(firstLessonId)) return;

    if (paymentRequestRejected) {
      autoPurchaseShownRef.current = true;
      setPurchaseDialogOpen(true);
      return;
    }

    const storageKey = `startqa:first-lesson-purchase-shown:${user.id}`;
    try {
      if (window.localStorage.getItem(storageKey) === "1") return;
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // Keep the one-time behavior for this mount if browser storage is unavailable.
    }
    autoPurchaseShownRef.current = true;
    setPurchaseDialogOpen(true);
  }, [
    completedIds,
    dataLoading,
    enrollment.kind,
    enrollment.status,
    isAdmin,
    lessons,
    loading,
    paymentRequestRejected,
    user,
  ]);

  if (loading || !user || dataLoading) {
    return (
      <>
        <HolidayGarland />
        <div className="min-h-[calc(100vh-7rem)] flex items-center justify-center text-muted-foreground">
          Загрузка…
        </div>
      </>
    );
  }

  const name =
    profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? "друг";
  const firstName = name.trim().split(/\s+/)[0] || name;
  const totalDays = lessons.length || 14;
  const completedCount = completedIds.size;
  const progressPct = totalDays ? Math.round((completedCount / totalDays) * 100) : 0;
  const isCourseCompleted = completedCount >= totalDays;
  const isTrialEnrollment = enrollment.kind === "trial" && enrollment.status === "trial";
  const firstLesson = lessons.find((lesson) => lesson.day_number === 1);
  const hasCompletedFirstLesson = Boolean(firstLesson && completedIds.has(firstLesson.id));
  const hasFullCourseAccess =
    (["individual", "group"].includes(enrollment.kind ?? "") &&
      enrollment.status === "pending_start") ||
    (["individual", "group"].includes(enrollment.kind ?? "") &&
      ["active", "completed"].includes(enrollment.status ?? "") &&
      Boolean(enrollment.accessUntil && Date.parse(enrollment.accessUntil) > Date.now())) ||
    (enrollment.kind === "legacy" && ["active", "completed"].includes(enrollment.status ?? ""));
  const paymentIsConfirmed = paymentRequestConfirmed || hasFullCourseAccess;
  const certificateRevoked = Boolean(certificate?.revoked_at);
  const currentDay = availableDay;
  const nextLesson =
    lessons.find((l) => l.day_number <= availableDay && !completedIds.has(l.id)) ??
    (isCourseCompleted ? lessons[0] : null);
  const isPostTrialLesson =
    isTrialEnrollment &&
    !isAdmin &&
    hasCompletedFirstLesson &&
    !hasFullCourseAccess &&
    !isCourseCompleted;
  const nextLessonCard =
    nextLesson ??
    (isPostTrialLesson
      ? (lessons.find((lesson) => lesson.day_number > availableDay) ?? null)
      : null);
  const archieLesson = nextLesson ?? lessons[0] ?? null;
  const pendingHomeworkCount = Object.values(homeworkStatusByLessonId).filter(
    (status) => status === "pending",
  ).length;
  const nextOpeningDay = availableDay < totalDays ? availableDay + 1 : null;
  const nextOpeningAt =
    courseStartAt && nextOpeningDay ? lessonOpensAt(courseStartAt, nextOpeningDay) : null;

  async function submitPaymentRequest() {
    if (!session?.access_token || paymentSubmitting || paymentRequestPending) return;
    setPaymentSubmitting(true);
    try {
      await submitStudentPaymentRequest({ data: { accessToken: session.access_token } });
      if (coursePromoCode) trackVkGoal("promo_order_created");
      setPaymentRequestPending(true);
      setPaymentRequestConfirmed(false);
      setPaymentRequestRejected(false);
      setPurchaseDialogOpen(false);
      toast.success("Заявка отправлена. Наставник проверит оплату.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отправить заявку");
    } finally {
      setPaymentSubmitting(false);
    }
  }

  async function copyPaymentMemo() {
    const memo = `Оплата QA Start, ${name}`;
    try {
      await navigator.clipboard.writeText(memo);
      toast.success("Комментарий к платежу скопирован");
    } catch {
      toast.error("Не удалось скопировать комментарий");
    }
  }

  async function copyRegistrationCredentials() {
    if (!registrationCredentials) return;
    try {
      await navigator.clipboard.writeText(
        `Логин: ${registrationCredentials.login}\nПароль: ${registrationCredentials.password}`,
      );
      toast.success("Логин и пароль скопированы");
    } catch {
      toast.error("Не удалось скопировать. Сохрани данные вручную.");
    }
  }

  return (
    <div className="min-h-screen bg-[var(--gradient-soft)] text-foreground">
      <CompletionConfetti enabled={isCourseCompleted} storageKey={user.id} />
      <Dialog open={registrationDialogOpen} onOpenChange={setRegistrationDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ты в QA Start!</DialogTitle>
            <DialogDescription>
              Аккаунт создан, ты уже вошёл. Сохрани логин и пароль, они понадобятся для следующих
              входов.
            </DialogDescription>
          </DialogHeader>
          {registrationCredentials && (
            <div className="space-y-4 rounded-2xl bg-primary/[0.04] p-4 sm:p-5">
              <p className="text-sm leading-6 text-muted-foreground">
                Письмо для подтверждения регистрации не отправляется. Email привязан для
                восстановления пароля.
              </p>
              <div>
                <p className="text-sm text-muted-foreground">Логин</p>
                <p className="mt-1 break-all font-mono text-lg font-semibold">
                  {registrationCredentials.login}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Email для восстановления</p>
                <p className="mt-1 break-all text-sm font-medium">{registrationCredentials.email}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Пароль</p>
                <p className="mt-1 break-all font-mono text-lg font-semibold">
                  {registrationCredentials.password}
                </p>
              </div>
            </div>
          )}
          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => void copyRegistrationCredentials()}>
              <Copy className="h-4 w-4" /> Скопировать логин и пароль
            </Button>
            <Button type="button" onClick={() => setRegistrationDialogOpen(false)}>
              Продолжить обучение
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={purchaseDialogOpen} onOpenChange={setPurchaseDialogOpen}>
        <DialogContent id="full-course" className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader className="pr-7 text-center sm:text-center">
            <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase text-primary">
              <CheckCircle2 className="h-4 w-4" />
              {isPostTrialLesson ? "Первый урок пройден" : "Полный курс QA Start"}
            </div>
            <DialogTitle className="pt-1 text-2xl font-extrabold sm:text-3xl">
              {isPostTrialLesson ? `Отличное начало, ${firstName}!` : "Продолжи обучение"}
            </DialogTitle>
            <DialogDescription className="text-sm sm:text-base">
              {isPostTrialLesson
                ? "Ты сделал первый шаг в профессию QA-инженера. Продолжим?"
                : "Открой все уроки и практику курса QA Start."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 md:grid-cols-2">
            <ul className="grid content-start gap-2 rounded-2xl border border-primary/15 bg-card p-3 sm:p-4">
              {[
                {
                  icon: HeartHandshake,
                  label: "Индивидуальное обучение без ожидания набора группы",
                },
                { icon: BookOpen, label: "14 интерактивных уроков с практикой" },
                { icon: Users, label: "Индивидуальная консультация с QA-инженером (1 час)" },
                { icon: ClipboardCheck, label: "9 домашних заданий с персональной проверкой" },
                { icon: MessageCircle, label: "Поддержка наставника и ИИ-помощника Арчи" },
                { icon: Award, label: "Сертификат об успешном прохождении курса" },
              ].map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="flex items-center gap-3 rounded-xl bg-primary/[0.04] p-3"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-semibold leading-snug">{label}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col items-center rounded-2xl bg-primary/[0.06] p-4 text-center sm:p-5">
              <div className="font-semibold">Полный курс QA Start</div>
              <div className="mt-1 text-3xl font-extrabold text-primary">
                {new Intl.NumberFormat("ru-RU", {
                  style: "currency",
                  currency: "RUB",
                  maximumFractionDigits: 0,
                }).format(courseTotalKopecks / 100)}
              </div>
              {courseDiscountKopecks > 0 && (
                <div className="mt-1 space-y-0.5 text-sm">
                  <p className="text-muted-foreground">
                    Стоимость курса:{" "}
                    <span className="line-through">
                      {new Intl.NumberFormat("ru-RU", {
                        style: "currency",
                        currency: "RUB",
                        maximumFractionDigits: 0,
                      }).format(coursePriceKopecks / 100)}
                    </span>
                  </p>
                  <p className="font-semibold text-primary">
                    {coursePromoCode ? `Промокод ${coursePromoCode}: ` : "Скидка: "}−
                    {new Intl.NumberFormat("ru-RU", {
                      style: "currency",
                      currency: "RUB",
                      maximumFractionDigits: 0,
                    }).format(courseDiscountKopecks / 100)}
                  </p>
                  <p className="font-bold">
                    Итого к оплате:{" "}
                    {new Intl.NumberFormat("ru-RU", {
                      style: "currency",
                      currency: "RUB",
                      maximumFractionDigits: 0,
                    }).format(courseTotalKopecks / 100)}
                  </p>
                </div>
              )}
              <div className="mt-3 flex w-52 flex-col items-center rounded-2xl bg-white p-3 shadow-sm sm:w-56">
                <img
                  src="/images/sbp.svg"
                  alt="СБП — Система быстрых платежей"
                  className="mb-2 h-7 w-14 object-contain"
                />
                <img
                  src="/images/payment-sbp-qr.png"
                  alt="Действующий QR-код оплаты QA Start по СБП"
                  className="h-40 w-40 object-contain sm:h-44 sm:w-44"
                />
              </div>
              <div className="mt-2 w-full rounded-xl border border-primary/15 bg-white/80 p-3">
                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  Отсканируй QR-код в приложении банка и
                  <br />
                  укажи это сообщение при переводе:
                </p>
                <div className="mt-2 flex w-full items-center justify-between gap-2 rounded-lg border border-primary/10 bg-white px-3 py-2 text-left text-xs">
                  <span className="min-w-0 break-words">Оплата QA Start, {name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    aria-label="Скопировать комментарий к платежу"
                    onClick={() => void copyPaymentMemo()}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {paymentRequestPending && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-amber-900">
              <Clock3 className="h-4 w-4 shrink-0" /> Оплата ожидает подтверждения
            </div>
          )}
          {paymentIsConfirmed && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-sm font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> Оплата подтверждена
            </div>
          )}
          {paymentRequestRejected && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-center text-sm font-semibold text-rose-800">
              <XCircle className="h-4 w-4 shrink-0" /> Оплата не подтверждена. Перевод не найден.
            </div>
          )}
          <div className="space-y-2">
            {!paymentRequestPending && !paymentIsConfirmed && (
              <Button
                className="w-full"
                size="lg"
                disabled={paymentSubmitting}
                onClick={() => void submitPaymentRequest()}
              >
                {paymentSubmitting ? "Отправляем…" : "Я оплатил"}
              </Button>
            )}
            <DialogClose asChild>
              <Button type="button" variant="ghost" className="w-full text-primary">
                {paymentRequestPending || paymentRequestRejected || paymentIsConfirmed
                  ? "Вернуться в личный кабинет"
                  : "Продолжу позже"}
              </Button>
            </DialogClose>
          </div>
          {!paymentRequestPending && !paymentIsConfirmed && !paymentRequestRejected && (
            <p className="border-t border-border pt-3 text-center text-xs text-muted-foreground">
              Доступ откроется после подтверждения оплаты администратором.
            </p>
          )}
        </DialogContent>
      </Dialog>
      <header className="sticky top-0 z-40 border-b border-primary/10 bg-background/85 shadow-[0_4px_18px_-14px_rgba(29,35,90,0.28)] backdrop-blur-xl">
        <div className="container-page flex min-h-[68px] items-center justify-between gap-4 py-2">
          <BrandLogo className="shrink-0" />
          <nav aria-label="Навигация по кабинету" className="hidden items-center gap-1 xl:flex">
            <a
              href="#top"
              aria-current="page"
              className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary"
            >
              <Home className="h-4 w-4" /> Главная
            </a>
            <a
              href="#all-lessons"
              className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-primary/5 hover:text-primary"
            >
              <BookOpen className="h-4 w-4" /> Мои уроки
            </a>
            <a
              href="#mentor-card"
              className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-primary/5 hover:text-primary"
            >
              <Users className="h-4 w-4" /> Наставник
            </a>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {isAdmin && (
              <Button asChild variant="soft" size="sm" className="hidden sm:inline-flex">
                <Link to="/admin">
                  <ShieldCheck className="h-4 w-4" /> Админка
                </Link>
              </Button>
            )}
            <NotificationBell />
            <div className="mx-1 hidden h-8 w-px bg-border sm:block" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 gap-2 rounded-full px-2.5 hover:bg-primary/5"
                  aria-label="Открыть меню профиля"
                >
                  <Avatar className="h-9 w-9 border border-primary/10 bg-primary-soft">
                    {profile?.avatar_url && (
                      <AvatarImage src={profile.avatar_url} alt={name} className="object-cover" />
                    )}
                    <AvatarFallback className="bg-primary-soft text-sm font-semibold text-primary">
                      {name[0]?.toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={() => void navigate({ to: "/profile" })}>
                  Профиль
                </DropdownMenuItem>
                {isAdmin && (
                  <DropdownMenuItem onSelect={() => void navigate({ to: "/admin" })}>
                    Админка
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void signOut()}>Выйти</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <nav
          aria-label="Навигация по кабинету"
          className="container-page flex gap-1 overflow-x-auto pb-2 xl:hidden"
        >
          <a
            href="#top"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary/10 px-3 py-2 text-xs font-semibold text-primary"
          >
            <Home className="h-4 w-4" /> Главная
          </a>
          <a
            href="#all-lessons"
            className="inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-primary/5 hover:text-primary"
          >
            <BookOpen className="h-4 w-4" /> Мои уроки
          </a>
          <a
            href="#mentor-card"
            className="inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-primary/5 hover:text-primary"
          >
            <Users className="h-4 w-4" /> Наставник
          </a>
        </nav>
      </header>
      <HolidayGarland />

      <main className="container-page space-y-6 py-6 md:py-8">
        <section
          id="top"
          className="relative isolate min-h-[260px] overflow-visible rounded-3xl px-6 py-6 text-primary-foreground shadow-[var(--shadow-glow)] md:min-h-[235px] md:px-10 md:py-7"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="relative z-10 max-w-3xl pb-24 md:w-[68%] md:pb-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              {isPostTrialLesson ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Flame className="h-3.5 w-3.5" />
              )}
              {isCourseCompleted
                ? "Курс завершён"
                : isPostTrialLesson
                  ? "Первый урок пройден"
                  : currentDay
                    ? `День ${currentDay} из ${totalDays}`
                    : "Ожидание начала"}
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight md:text-4xl">
              {isCourseCompleted
                ? `Поздравляем, ${name}`
                : isPostTrialLesson
                  ? `Отличное начало, ${firstName}!`
                  : `Привет, ${name} 👋`}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90 md:text-base">
              {isCourseCompleted
                ? "Ты успешно завершил(а) курс. Материалы останутся в кабинете навсегда: возвращайся к урокам и повторяй темы в своём темпе."
                : isPostTrialLesson
                  ? "Ты сделал первый шаг в профессию QA-инженера. Впереди ещё много интересного!"
                  : currentDay === 0
                    ? courseStartAt
                      ? `Первый урок откроется ${formatCourseDate(courseStartAt)}.`
                      : "Дату начала обучения назначит администратор."
                    : "Каждый день помогает лучше понимать QA и увереннее разбираться в материалах курса."}
            </p>
            <div className="mt-4 max-w-xl">
              <div className="mb-2 flex justify-between text-sm text-white/90">
                <span>
                  {isPostTrialLesson
                    ? `${completedCount} из ${totalDays} уроков`
                    : "Прогресс курса"}
                </span>
                <span className="font-bold">{progressPct}%</span>
              </div>
              <div
                className="h-2.5 overflow-hidden rounded-full bg-white/25"
                role="progressbar"
                aria-label="Прогресс курса"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPct}
              >
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
          <img
            src={archieWelcome}
            alt="Арчи приветствует ученика за ноутбуком"
            width={520}
            height={520}
            fetchPriority="high"
            className="pointer-events-none absolute bottom-0 right-0 z-0 h-40 w-40 object-contain sm:h-48 sm:w-48 md:right-5 md:h-[270px] md:w-[300px]"
          />
        </section>

        <div
          className={`grid gap-4 ${!isTrialEnrollment && !isCourseCompleted && !hasFullCourseAccess ? "" : "lg:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)]"}`}
        >
          <section className="flex min-h-[188px] flex-col justify-between rounded-3xl border border-primary/15 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {isCourseCompleted
                  ? "Материалы курса"
                  : isPostTrialLesson
                    ? "Следующий урок"
                    : completedCount === 0
                      ? "Первый урок"
                      : "Следующий урок"}
              </div>
              {!isCourseCompleted && nextLessonCard && (
                <span className="text-sm font-bold text-primary">
                  День {nextLessonCard.day_number}
                </span>
              )}
            </div>
            <div className="mt-3">
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                {isCourseCompleted
                  ? "Выбери урок для повторения"
                  : (nextLessonCard?.title ?? "Новый урок скоро откроется")}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {isCourseCompleted
                  ? "Все темы курса доступны для повторения в своём темпе."
                  : isPostTrialLesson && nextLessonCard && nextLessonCard.day_number > availableDay
                    ? "Роли в команде, взаимодействие участников и место QA."
                    : (nextLessonCard?.description ??
                      (nextOpeningAt ? `Урок откроется ${formatCourseDate(nextOpeningAt)}.` : ""))}
              </p>
            </div>
            {(isCourseCompleted || nextLessonCard) && (
              <div className="mt-5">
                {isCourseCompleted ? (
                  <Button asChild variant="hero">
                    <a href="#all-lessons">
                      <BookOpen className="h-4 w-4" /> Перейти к урокам
                    </a>
                  </Button>
                ) : nextLessonCard &&
                  nextLessonCard.day_number > availableDay &&
                  isPostTrialLesson ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary">
                      <Lock className="h-4 w-4" /> Доступен в полном курсе
                    </span>
                    <Button variant="hero" onClick={() => setPurchaseDialogOpen(true)}>
                      Открыть полный курс <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <Button asChild variant="hero">
                    <Link to="/lessons/$day" params={{ day: String(nextLessonCard!.day_number) }}>
                      <PlayCircle className="h-4 w-4" />{" "}
                      {completedCount === 0 ? "Начать урок" : "Продолжить"}
                    </Link>
                  </Button>
                )}
              </div>
            )}
          </section>

          {isTrialEnrollment && !isAdmin ? (
            <aside className="flex min-h-[188px] flex-col justify-between rounded-3xl bg-gradient-to-br from-primary to-primary-glow p-5 text-white shadow-[var(--shadow-glow)] sm:p-6">
              <div>
                <div className="flex items-center gap-2 text-lg font-extrabold">
                  <QrCode className="h-5 w-5" /> Продолжи обучение
                </div>
                <p className="mt-2 text-sm leading-relaxed text-white/90">
                  Ещё 13 уроков и практика, проверка заданий и индивидуальная встреча 1 на 1 с
                  QA-инженером на 60 минут.
                </p>
              </div>
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-sm text-white/90">Стоимость курса</span>
                  <strong className="text-2xl font-extrabold">
                    {new Intl.NumberFormat("ru-RU", {
                      style: "currency",
                      currency: "RUB",
                      maximumFractionDigits: 0,
                    }).format(courseTotalKopecks / 100)}
                  </strong>
                </div>
                <Button
                  className="w-full bg-white text-primary hover:bg-white/90"
                  onClick={() => setPurchaseDialogOpen(true)}
                >
                  {paymentRequestPending
                    ? "Оплата на проверке"
                    : paymentRequestRejected
                      ? "Повторно сообщить об оплате"
                      : "Открыть полный курс"}
                </Button>
              </div>
            </aside>
          ) : isCourseCompleted ? (
            <aside
              className={`flex min-h-[188px] flex-col justify-between rounded-3xl border p-5 shadow-[var(--shadow-soft)] sm:p-6 ${certificateRevoked ? "border-red-200 bg-red-50" : "border-primary/15 bg-card"}`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${certificateRevoked ? "bg-red-100 text-red-600" : "bg-primary-soft text-primary"}`}
                >
                  {certificateRevoked ? (
                    <TriangleAlert className="h-5 w-5" />
                  ) : (
                    <Award className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="font-extrabold">
                    {certificateRevoked ? "Сертификат аннулирован" : "Цифровой сертификат"}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {certificate?.certificate_number ??
                      "Сертификат появится после принятия последнего задания."}
                  </p>
                </div>
              </div>
              {certificate && (
                <Button
                  asChild
                  variant={certificateRevoked ? "outline" : "hero"}
                  className="mt-4 w-full"
                >
                  <Link to="/certificates/$code" params={{ code: certificate.verification_code }}>
                    {certificateRevoked ? "Посмотреть статус" : "Открыть сертификат"}{" "}
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                </Button>
              )}
            </aside>
          ) : hasFullCourseAccess ? (
            <aside className="rounded-3xl border border-primary/15 bg-primary-soft/65 p-5 shadow-[var(--shadow-soft)] sm:p-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> Полный доступ активирован
              </div>
              <h2 className="mt-3 text-lg font-extrabold leading-tight sm:text-xl">
                Все возможности курса — твои!
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Учись, практикуйся и развивайся вместе с наставником.
              </p>
              <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                {[
                  { icon: BookOpen, label: "14 интерактивных уроков" },
                  { icon: ClipboardCheck, label: "Персональная проверка заданий" },
                  { icon: Video, label: "Индивидуальная встреча 1 на 1 с наставником" },
                  { icon: Award, label: "Сертификат об успешном прохождении" },
                ].map(({ icon: Icon, label }) => (
                  <li
                    key={label}
                    className="flex min-w-0 items-center gap-2 rounded-xl bg-white/70 px-3 py-2"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-primary" />
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                variant="outline"
                className="mt-4 w-full bg-white/80"
                onClick={() => setPurchaseDialogOpen(true)}
              >
                <QrCode className="h-4 w-4" /> Реквизиты и статус оплаты
              </Button>
            </aside>
          ) : null}
        </div>

        <section
          id="homework-summary"
          aria-label="Сводка обучения"
          className="grid gap-3 sm:grid-cols-3"
        >
          <StatCard
            icon={BookOpen}
            label="Уроков пройдено"
            value={`${completedCount} / ${totalDays}`}
          />
          <StatCard
            icon={CheckCircle2}
            iconClassName="text-emerald-600"
            label="ДЗ принято"
            value={`${hwApproved} / ${homeworkSnapshots.length}`}
          />
          <StatCard icon={Hourglass} label="ДЗ на проверке" value={String(pendingHomeworkCount)} />
        </section>

        {meetings.length > 0 && (
          <section className="rounded-3xl border border-primary/15 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6">
            <div className="mb-4 flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              <h2 className="text-xl font-extrabold">Встречи с наставником</h2>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {meetings.map((meeting) => {
                const status = getMeetingStatus(meeting, meetingNow);
                const StatusIcon = status.icon;
                const canJoin =
                  Boolean(meeting.meeting_url) &&
                  ["Скоро начнётся", "Встреча уже идёт"].includes(status.label);
                return (
                  <article
                    key={meeting.id}
                    className="rounded-2xl border border-primary/10 bg-background/75 p-4 shadow-[var(--shadow-soft)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Встреча {meeting.position}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5" /> {status.label}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold leading-tight">
                      {meeting.title}
                    </h3>
                    <p className="mt-1 text-sm font-medium text-primary">
                      {formatMeetingDate(meeting.starts_at)}
                    </p>
                    {meeting.description && (
                      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                        {meeting.description}
                      </p>
                    )}
                    {meeting.recording_url ? (
                      <Button asChild variant="hero" size="sm" className="mt-4">
                        <a href={meeting.recording_url} target="_blank" rel="noreferrer">
                          <Video className="h-4 w-4" /> Посмотреть запись
                        </a>
                      </Button>
                    ) : canJoin && meeting.meeting_url ? (
                      <Button asChild variant="hero" size="sm" className="mt-4">
                        <a href={meeting.meeting_url} target="_blank" rel="noreferrer">
                          <Video className="h-4 w-4" /> Подключиться к встрече
                        </a>
                      </Button>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(320px,1fr)]">
          <section
            id="all-lessons"
            className="rounded-3xl border border-primary/15 bg-card p-4 shadow-[var(--shadow-soft)] sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">Все уроки курса</h2>
              <span className="text-sm font-medium text-muted-foreground">{totalDays} дней</span>
            </div>
            <TooltipProvider delayDuration={150}>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {lessons.map((l) => {
                  const isDone = completedIds.has(l.id);
                  const homeworkStatus = homeworkStatusByLessonId[l.id];
                  const isLocked = l.day_number > availableDay;
                  const isTrialPaywallLesson = isLocked && isPostTrialLesson;
                  const homeworkSnapshot = homeworkSnapshots.find(
                    (snapshot) => snapshot.lessonId === l.id,
                  );
                  const presentation =
                    lessonPresentation[l.day_number - 1] ?? lessonPresentation[0];
                  const statusIcon =
                    homeworkStatus === "approved" ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            aria-label="ДЗ принято"
                            tabIndex={0}
                            className="inline-flex text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>ДЗ принято</TooltipContent>
                      </Tooltip>
                    ) : homeworkStatus === "pending" ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            aria-label="ДЗ на проверке"
                            tabIndex={0}
                            className="inline-flex text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                          >
                            <Clock3 className="h-4 w-4" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>ДЗ на проверке</TooltipContent>
                      </Tooltip>
                    ) : homeworkStatus === "rejected" ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            aria-label="ДЗ на доработке"
                            tabIndex={0}
                            className="inline-flex text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>ДЗ на доработке</TooltipContent>
                      </Tooltip>
                    ) : isDone ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            aria-label="Урок пройден"
                            tabIndex={0}
                            className="inline-flex text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>Урок пройден</TooltipContent>
                      </Tooltip>
                    ) : isLocked ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            aria-label="Урок пока недоступен"
                            tabIndex={0}
                            className="inline-flex text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                          >
                            <Lock className="h-3.5 w-3.5" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>Урок пока недоступен</TooltipContent>
                      </Tooltip>
                    ) : (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            aria-label="Урок доступен"
                            tabIndex={0}
                            className="inline-flex text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                          >
                            <ArrowRight className="h-4 w-4" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>Урок доступен</TooltipContent>
                      </Tooltip>
                    );
                  const currentHomeworkStatus = homeworkStatusByLessonId[l.id];
                  const homeworkLabel = !homeworkSnapshot?.assigned
                    ? ""
                    : !homeworkSnapshot.firstSubmittedAt
                      ? "ДЗ не отправлено"
                      : currentHomeworkStatus === "approved"
                        ? "ДЗ принято"
                        : currentHomeworkStatus === "rejected"
                          ? "Нужна доработка ДЗ"
                          : currentHomeworkStatus === "pending"
                            ? "ДЗ на проверке"
                            : "ДЗ отправлено";
                  const cardContent = (
                    <div className="flex min-h-[104px] items-start gap-3">
                      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                        <presentation.icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            День {l.day_number}
                          </span>
                          {statusIcon}
                        </div>
                        <h3 className="mt-1 line-clamp-2 font-display text-sm font-extrabold leading-snug">
                          {l.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {presentation.desc}
                        </p>
                        {homeworkLabel && (
                          <p className="mt-1 text-[11px] font-medium text-primary">
                            {homeworkLabel}
                          </p>
                        )}
                        {isTrialPaywallLesson ? (
                          <p className="mt-1 text-[11px] font-semibold text-primary">
                            Доступен в полном курсе
                          </p>
                        ) : isLocked && courseStartAt ? (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Откроется {formatCourseDate(lessonOpensAt(courseStartAt, l.day_number))}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                  return isTrialPaywallLesson ? (
                    <button
                      key={l.id}
                      type="button"
                      aria-label={`Открыть полный курс: ${l.title}`}
                      onClick={() => setPurchaseDialogOpen(true)}
                      className="w-full rounded-2xl border border-primary/15 bg-muted/35 p-3.5 text-left transition hover:border-primary/40 hover:bg-primary/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {cardContent}
                    </button>
                  ) : isLocked ? (
                    <div
                      key={l.id}
                      className="rounded-2xl border border-border/80 bg-muted/35 p-3.5"
                      aria-disabled="true"
                    >
                      {cardContent}
                    </div>
                  ) : (
                    <Link
                      key={l.id}
                      to="/lessons/$day"
                      params={{ day: String(l.day_number) }}
                      className="rounded-2xl border border-primary/10 bg-background/75 p-3.5 shadow-[var(--shadow-soft)] transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {cardContent}
                    </Link>
                  );
                })}
              </div>
            </TooltipProvider>
          </section>

          <aside className="space-y-4">
            {session?.access_token && archieLesson ? (
              <ArchieChat
                key={`dashboard:${user.id}:${archieLesson.id}`}
                accessToken={session.access_token}
                lessonId={archieLesson.id}
                studentId={user.id}
                lessonCompleted={completedIds.has(archieLesson.id)}
                lessonDay={archieLesson.day_number}
                progressSignature={`${completedCount}:${currentDay}:${hwApproved}`}
                embedded
              />
            ) : (
              <div className="flex min-h-[400px] items-center justify-center rounded-3xl border border-primary/15 bg-card p-6 text-center text-sm text-muted-foreground shadow-[var(--shadow-soft)]">
                Арчи появится здесь, когда откроется первый урок.
              </div>
            )}
            <section
              id="mentor-card"
              className="rounded-3xl border border-primary/15 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6"
            >
              <div className="flex items-center gap-3">
                <img
                  src={mentorPhoto}
                  alt="Артур Михайлов, наставник"
                  className="h-12 w-12 shrink-0 rounded-full object-cover object-[center_30%] ring-1 ring-primary/10"
                />
                <h2 className="text-lg font-extrabold">Наставник</h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Опытный QA-специалист на связи 24/7, ответит на вопросы и поможет, если что-то не
                получается.
              </p>
              {session?.access_token && <StudentMeetingPortal accessToken={session.access_token} />}
              <Button
                asChild
                variant="outline"
                className="mt-4 w-full border-primary/35 text-primary hover:bg-primary/5"
              >
                <a href="https://vk.ru/qa_school" target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" /> Написать наставнику
                </a>
              </Button>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
function StatCard({
  icon: Icon,
  label,
  value,
  iconClassName,
}: {
  icon: typeof BookOpen;
  label: string;
  value: string;
  iconClassName?: string;
}) {
  return (
    <div className="rounded-2xl border border-primary/15 bg-card/90 p-4 shadow-[var(--shadow-soft)] sm:p-5">
      <div className="flex items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Icon className={`h-6 w-6 ${iconClassName ?? ""}`} />
        </div>
        <div className="min-w-0">
          <div className="font-display text-2xl font-extrabold leading-tight">{value}</div>
          <div className="mt-1 text-sm leading-tight text-muted-foreground">{label}</div>
        </div>
      </div>
    </div>
  );
}
