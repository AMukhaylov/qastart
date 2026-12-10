import { createFileRoute, useNavigate, Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  PlayCircle,
  Trophy,
  Flame,
  ArrowRight,
  RotateCcw,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Lock,
  Award,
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BrandLogo } from "@/components/brand-logo";
import { CompletionConfetti } from "@/components/completion-confetti";
import { NotificationBell } from "@/components/notification-bell";
import { HolidayGarland } from "@/components/holiday-garland";
import { ArchieChat } from "@/components/archie-chat";
import { useAuth } from "@/hooks/use-auth";
import { ensureCurrentUserCertificate } from "@/server/certificates.functions";
import { getStudentDashboardData } from "@/server/dashboard.functions";
import { applyFinalQuizCompletion } from "@/lib/course-completion";
import { getAcceptedSqlHomeworkLessonIds } from "@/lib/homework-status";
import { listPublishedMeetings } from "@/server/meetings.functions";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCourseDate, lessonOpensAt } from "@/lib/course-schedule";
import { formatMoscowDateTime } from "@/lib/moscow-time";
import type { HomeworkSnapshot } from "@/lib/course-homework";

export const Route = createFileRoute("/dashboard")({
  component: Dashboard,
});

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
  return formatMoscowDateTime(value, "Дата скоро появится");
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
  const [homeworkCounts, setHomeworkCounts] = useState({
    assigned: 0,
    submitted: 0,
    notSubmitted: 0,
    sameCalendarDay: 0,
    under24Hours: 0,
    hours24To48: 0,
    hours48To72: 0,
    over72Hours: 0,
    averageDelayHours: null as number | null,
    medianDelayHours: null as number | null,
  });
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [enrollment, setEnrollment] = useState<{ kind: string | null; status: string | null }>({
    kind: null,
    status: null,
  });
  const [coursePriceKopecks, setCoursePriceKopecks] = useState(500000);
  const [dataLoading, setDataLoading] = useState(true);
  const loadedUserIdRef = useRef<string | null>(null);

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
    if (loadedUserIdRef.current === user.id) return;
    let cancelled = false;
    setDataLoading(true);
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
        setHomeworkCounts(dashboardData.homeworkCounts);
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
        });
        setCoursePriceKopecks(dashboardData.coursePriceKopecks ?? 500000);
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
  }, [user?.id, location.pathname]);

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
  const totalDays = lessons.length || 14;
  const completedCount = completedIds.size;
  const progressPct = totalDays ? Math.round((completedCount / totalDays) * 100) : 0;
  const isCourseCompleted = completedCount >= totalDays;
  const isTrialEnrollment = enrollment.kind === "trial" && enrollment.status === "trial";
  const certificateRevoked = Boolean(certificate?.revoked_at);
  const currentDay = availableDay;
  const nextLesson =
    lessons.find((l) => l.day_number <= availableDay && !completedIds.has(l.id)) ??
    (isCourseCompleted ? lessons[0] : null);
  const archieLesson = nextLesson ?? lessons[0] ?? null;
  const nextOpeningDay = availableDay < totalDays ? availableDay + 1 : null;
  const nextOpeningAt =
    courseStartAt && nextOpeningDay ? lessonOpensAt(courseStartAt, nextOpeningDay) : null;

  return (
    <div className="min-h-screen bg-[var(--gradient-soft)]">
      <CompletionConfetti enabled={isCourseCompleted} storageKey={user.id} />
      <header className="border-b border-border bg-background/70 backdrop-blur-md">
        <div className="container-page h-16 flex items-center justify-between">
          <BrandLogo />
          <div className="flex items-center gap-3">
            <NotificationBell />
            {isAdmin && (
              <Button asChild variant="soft" size="sm">
                <Link to="/admin">
                  <ShieldCheck className="h-4 w-4" /> Админка
                </Link>
              </Button>
            )}
            <Link
              to="/profile"
              aria-label="Открыть личный профиль"
              title="Открыть личный профиль"
              className="inline-flex rounded-full transition hover:ring-4 hover:ring-primary/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
            >
              <Avatar className="h-9 w-9 cursor-pointer border border-primary/10 bg-primary-soft">
                {profile?.avatar_url && (
                  <AvatarImage src={profile.avatar_url} alt={name} className="object-cover" />
                )}
                <AvatarFallback className="bg-primary-soft text-sm font-semibold text-primary">
                  {name[0]?.toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </Link>
            <Button variant="ghost" size="sm" onClick={signOut}>
              Выйти
            </Button>
          </div>
        </div>
      </header>
      <HolidayGarland />

      <main className="container-page py-10 space-y-8">
        {/* Greeting */}
        <section
          className="rounded-3xl p-8 md:p-10 text-primary-foreground shadow-[var(--shadow-glow)] relative overflow-hidden"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10 blur-3xl" />
          <div className="relative z-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-stretch">
            <div className="flex min-h-[440px] flex-col justify-between">
              <div className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
                <Flame className="h-3.5 w-3.5" />{" "}
                {isCourseCompleted
                  ? "Курс завершён"
                  : currentDay
                    ? `День ${currentDay} из ${totalDays}`
                    : "Ожидание начала"}
              </div>
              <div className="flex min-h-[280px] flex-1 items-center justify-center py-3 lg:min-h-0">
                {session?.access_token && archieLesson ? (
                  <ArchieChat
                    key={`dashboard:${user.id}:${archieLesson.id}`}
                    accessToken={session.access_token}
                    lessonId={archieLesson.id}
                    studentId={user.id}
                    lessonCompleted={completedIds.has(archieLesson.id)}
                    progressSignature={`${completedCount}:${currentDay}:${hwApproved}`}
                    embedded
                  />
                ) : (
                  <div className="flex h-[min(330px,52vh)] min-h-[260px] w-full items-center justify-center rounded-2xl border border-white/35 bg-white/10 px-6 text-center text-sm text-white/85">
                    Арчи появится здесь, когда откроется первый урок.
                  </div>
                )}
              </div>
              <div className="max-w-2xl">
                <h1 className="mt-4 text-3xl md:text-4xl font-extrabold tracking-tight">
                  {isCourseCompleted ? `Поздравляем, ${name}` : `Привет, ${name} 👋`}
                </h1>
                <p className="mt-2 opacity-90">
                  {isCourseCompleted
                    ? "Ты успешно завершил(а) курс. Материалы останутся в кабинете навсегда: можно возвращаться к урокам и повторять темы в своём темпе."
                    : currentDay === 0
                      ? courseStartAt
                        ? `Ваше обучение ещё не началось. Первый урок откроется ${formatCourseDate(courseStartAt)}.`
                        : "Ваше обучение ещё не началось. Дату начала назначит администратор."
                      : "Каждый день помогает лучше понимать QA и увереннее разбираться в материалах курса."}
                </p>

                <div className="mt-6">
                  <div className="flex justify-between text-sm mb-2 opacity-90">
                    <span>Прогресс курса</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full bg-white rounded-full transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {isTrialEnrollment && !isAdmin ? (
              <aside className="rounded-2xl border border-white/25 bg-white/12 p-5 text-white shadow-sm backdrop-blur">
                <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-white/85">
                  <QrCode className="h-4 w-4" /> Полный курс
                </div>
                <p className="mt-2 text-sm leading-relaxed text-white/90">
                  Хочешь пройти весь курс? Оплати его по QR-коду.
                </p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="text-sm text-white/85">Стоимость курса</span>
                  <strong className="text-xl font-extrabold">
                    {new Intl.NumberFormat("ru-RU", {
                      style: "currency",
                      currency: "RUB",
                      maximumFractionDigits: 0,
                    }).format(coursePriceKopecks / 100)}
                  </strong>
                </div>
                <div className="mx-auto mt-4 w-fit rounded-xl bg-white p-2">
                  <img
                    src="/images/payment-sbp-qr.png"
                    alt="QR-код для оплаты полного курса QA Start"
                    className="h-40 w-40 object-contain"
                    loading="lazy"
                  />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-white/90">
                  В приложении банка введи сумму и комментарий:{" "}
                  <span className="font-bold">Оплата за курс QA Start, {name}</span>.
                </p>
                <p className="mt-2 text-xs leading-relaxed text-white/90">
                  После подтверждения оплаты чек отправим на эл. почту, указанную при регистрации, и
                  откроем полный доступ к курсу.
                </p>
              </aside>
            ) : (
              isCourseCompleted && (
                <div
                  className={`rounded-2xl border p-5 backdrop-blur lg:w-[330px] ${
                    certificateRevoked
                      ? "border-red-200 bg-red-500/95 text-white shadow-[0_20px_45px_rgba(220,38,38,0.28)]"
                      : "border-white/25 bg-white/12"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        certificateRevoked ? "bg-white/20 text-white" : "bg-white/20 text-white"
                      }`}
                    >
                      {certificateRevoked ? (
                        <TriangleAlert className="h-5 w-5" />
                      ) : (
                        <Award className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-semibold uppercase tracking-wide opacity-80">
                        {certificateRevoked ? "Сертификат аннулирован" : "Цифровой сертификат"}
                      </div>
                      {certificate ? (
                        <p className="mt-1 text-sm leading-relaxed opacity-90">
                          {certificateRevoked
                            ? `Сертификат ${certificate.certificate_number} аннулирован. Он больше не подтверждает прохождение курса.`
                            : `Сертификат ${certificate.certificate_number} уже доступен для просмотра, скачивания и проверки подлинности.`}
                        </p>
                      ) : (
                        <p className="mt-1 text-sm leading-relaxed opacity-90">
                          Сертификат появится здесь после принятия последнего домашнего задания.
                        </p>
                      )}
                    </div>
                  </div>
                  {certificate && (
                    <Button
                      asChild
                      className={`mt-5 w-full bg-white hover:bg-white/90 ${
                        certificateRevoked ? "text-red-600" : "text-primary"
                      }`}
                    >
                      <Link
                        to="/certificates/$code"
                        params={{ code: certificate.verification_code }}
                      >
                        {certificateRevoked ? "Посмотреть статус" : "Открыть сертификат"}{" "}
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    </Button>
                  )}
                </div>
              )
            )}
          </div>
        </section>

        {meetings.length > 0 && (
          <section className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Онлайн-встречи
                </div>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight">
                  Ссылки на встречи курса
                </h2>
              </div>
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {meetings.map((meeting) => (
                <div key={meeting.id} className="rounded-xl border border-border bg-background p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                      <CalendarDays className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Встреча {meeting.position}
                      </div>
                      <h3 className="mt-1 font-display text-lg font-bold leading-tight">
                        {meeting.title}
                      </h3>
                      <p className="mt-1 text-sm font-medium text-primary">
                        {formatMeetingDate(meeting.starts_at)}
                      </p>
                    </div>
                  </div>
                  {meeting.description && (
                    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                      {meeting.description}
                    </p>
                  )}
                  {meeting.recording_url ? (
                    <Button asChild variant="hero" className="mt-5">
                      <a href={meeting.recording_url} target="_blank" rel="noreferrer">
                        <Video className="h-4 w-4" /> Посмотреть запись
                      </a>
                    </Button>
                  ) : meeting.meeting_url ? (
                    <Button asChild variant="hero" className="mt-5">
                      <a href={meeting.meeting_url} target="_blank" rel="noreferrer">
                        <Video className="h-4 w-4" /> Перейти на встречу
                      </a>
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Course focus */}
          {(isCourseCompleted || nextLesson || nextOpeningAt) && (
            <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-7 shadow-[var(--shadow-soft)]">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {isCourseCompleted
                    ? "Материалы курса"
                    : !nextLesson
                      ? "Следующий урок"
                      : completedCount === 0
                        ? "Первый урок"
                        : "Следующий урок"}
                </div>
                {!isCourseCompleted && nextLesson && (
                  <div className="text-xs text-primary font-semibold">
                    День {nextLesson.day_number}
                  </div>
                )}
              </div>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
                {isCourseCompleted
                  ? "Выбери урок для повторения"
                  : (nextLesson?.title ?? "Новый урок скоро откроется")}
              </h2>
              <p className="mt-2 text-muted-foreground">
                {isCourseCompleted
                  ? "Ниже собраны все темы курса. Открой любой урок, чтобы повторить материал в своём темпе."
                  : (nextLesson?.description ??
                    (nextOpeningAt ? `Урок откроется ${formatCourseDate(nextOpeningAt)}.` : ""))}
              </p>
              <div className="mt-6 flex items-center gap-3">
                {(isCourseCompleted || nextLesson) && (
                  <Button asChild variant="hero" size="lg">
                    {isCourseCompleted ? (
                      <a href="#all-lessons">
                        <BookOpen className="h-5 w-5" /> Перейти к урокам
                      </a>
                    ) : (
                      <Link to="/lessons/$day" params={{ day: String(nextLesson!.day_number) }}>
                        <PlayCircle className="h-5 w-5" />{" "}
                        {completedCount === 0 ? "Начать урок" : "Продолжить"}
                      </Link>
                    )}
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="space-y-4">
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
            <p className="px-2 text-xs text-muted-foreground">
              Отправлено: {homeworkCounts.submitted}
            </p>
            <StatCard icon={Trophy} label="Прогресс" value={`${progressPct}%`} />
          </div>
        </div>

        {/* All lessons */}
        <section
          id="all-lessons"
          className="rounded-2xl border border-border bg-card p-7 shadow-[var(--shadow-soft)]"
        >
          <h3 className="text-xl font-extrabold mb-6">Все уроки курса</h3>
          <TooltipProvider delayDuration={150}>
            <div className="grid sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-4">
              {lessons.map((l) => {
                const isDone = completedIds.has(l.id);
                const homeworkStatus = homeworkStatusByLessonId[l.id];
                const isLocked = l.day_number > availableDay;
                const homeworkSnapshot = homeworkSnapshots.find(
                  (snapshot) => snapshot.lessonId === l.id,
                );
                const presentation = lessonPresentation[l.day_number - 1] ?? lessonPresentation[0];
                const statusIcon =
                  homeworkStatus === "approved" ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          aria-label="ДЗ принято"
                          tabIndex={0}
                          className="inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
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
                const cardContent = (
                  <>
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                        <presentation.icon className="h-5 w-5" />
                      </div>
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                        День {l.day_number}
                      </span>
                    </div>
                    <div className="mt-4 font-display font-bold text-sm leading-snug">
                      {l.title}
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                      {presentation.desc}
                    </p>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                      {isLocked && courseStartAt ? (
                        <p className="text-xs text-muted-foreground">
                          Откроется {formatCourseDate(lessonOpensAt(courseStartAt, l.day_number))}
                        </p>
                      ) : (
                        <span />
                      )}
                      {statusIcon}
                    </div>
                    {homeworkSnapshot?.assigned && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        ДЗ:{" "}
                        {!homeworkSnapshot.firstSubmittedAt
                          ? "не отправлено"
                          : homeworkStatusByLessonId[l.id] === "approved"
                            ? "проверено"
                            : homeworkStatusByLessonId[l.id] === "rejected"
                              ? "на доработке"
                              : homeworkStatusByLessonId[l.id] === "pending"
                                ? "отправлено, на проверке"
                                : "отправлено"}
                      </p>
                    )}
                  </>
                );
                return isLocked ? (
                  <div
                    key={l.id}
                    className="group flex min-h-[220px] flex-col rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
                    aria-disabled="true"
                  >
                    {cardContent}
                  </div>
                ) : (
                  <Link
                    key={l.id}
                    to="/lessons/$day"
                    params={{ day: String(l.day_number) }}
                    className="group flex min-h-[220px] flex-col rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition-all hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5"
                  >
                    {cardContent}
                  </Link>
                );
              })}
            </div>
          </TooltipProvider>
        </section>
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
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-center justify-between">
        <div className="h-10 w-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center">
          <Icon className={`h-5 w-5 ${iconClassName ?? ""}`} />
        </div>
        <div className="text-2xl font-extrabold font-display">{value}</div>
      </div>
      <div className="mt-3 text-sm text-muted-foreground">{label}</div>
    </div>
  );
}
