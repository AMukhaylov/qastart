import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import { getAdminCourseAnalytics } from "@/server/analytics.functions";
import { getAdminFreeLessonAnalytics } from "@/server/free-lesson.functions";
import { buildAnalyticsExport } from "@/lib/analytics-export";
import { filterAnalyticsStudentRows } from "@/lib/analytics-filters";
import { COURSE_TIME_ZONE, formatCourseDateTime } from "@/lib/course-schedule";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export const Route = createFileRoute("/admin/analytics")({ component: AdminAnalytics });

type Analytics = Awaited<ReturnType<typeof getAdminCourseAnalytics>>;
type FreeLessonAnalytics = Awaited<ReturnType<typeof getAdminFreeLessonAnalytics>>;

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: COURSE_TIME_ZONE,
  });
}

function formatHours(value: number | null) {
  if (value === null) return "—";
  if (value < 1) return `${Math.round(value * 60)} мин`;
  if (value < 24) return `${Number(value.toFixed(1))} ч`;
  const days = value / 24;
  return `${Number.isInteger(days) ? days : days.toFixed(1)} дн.`;
}

function formatMaybeCourseDateTime(value: string | null) {
  return value ? formatCourseDateTime(value) : "—";
}

function getStudentStatus(student: Analytics["students"][number]) {
  if (student.passedCourse) return "completed";
  if (!student.firstActivityAt) return "not_started";
  if ((student.idleDays ?? 0) >= 14) return "inactive14";
  if ((student.idleDays ?? 0) >= 7) return "inactive7";
  return "studying";
}

function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  onClick,
}: {
  label: string;
  value: string | number;
  hint: string;
  icon: typeof Users;
  onClick?: () => void;
}) {
  return (
    <section
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] ${onClick ? "cursor-pointer transition hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : ""}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 text-3xl font-extrabold tracking-tight">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </section>
  );
}

function ProgressRow({ label, value, total }: { label: string; value: number; total: number }) {
  const percent = total ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-4 text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">
          {value}{" "}
          <span className="text-muted-foreground">
            / {total} · {percent}%
          </span>
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function CollapsibleAnalyticsTable({
  title,
  storageKey,
  heading,
  className,
  children,
}: {
  title: string;
  storageKey: string;
  heading: ReactNode;
  className: string;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  const contentId = useId();

  useEffect(() => {
    let savedExpanded = true;
    try {
      savedExpanded = window.localStorage.getItem(storageKey) !== "false";
    } catch {
      // Keep the tables usable if browser storage is unavailable.
    }
    setExpanded(savedExpanded);
    setLoadedStorageKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    if (loadedStorageKey !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, String(expanded));
    } catch {
      // The controls still work for this visit if browser storage is unavailable.
    }
  }, [expanded, loadedStorageKey, storageKey]);

  return (
    <section className={className}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">{heading}</div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={expanded}
          aria-controls={contentId}
          aria-label={`${expanded ? "Скрыть" : "Показать"} таблицу: ${title}`}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {expanded ? "Скрыть таблицу" : "Показать таблицу"}
        </Button>
      </div>
      <div id={contentId} hidden={!expanded}>
        {children}
      </div>
    </section>
  );
}

function AdminAnalytics() {
  const { session, isAdmin } = useAuth();
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [freeLessonAnalytics, setFreeLessonAnalytics] = useState<FreeLessonAnalytics | null>(null);
  const [freeLessonDays, setFreeLessonDays] = useState<7 | 30 | 90>(30);
  const [freeLessonLoading, setFreeLessonLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [studentStatusFilter, setStudentStatusFilter] = useState("all");
  const [studentSort, setStudentSort] = useState("idle");
  const [questionSearch, setQuestionSearch] = useState("");
  const [questionLesson, setQuestionLesson] = useState("all");
  const [sortLessonsByCompletion, setSortLessonsByCompletion] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [questionTab, setQuestionTab] = useState<"lesson" | "final">("lesson");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    groupId: "",
    paymentStatus: "all" as "all" | "paid" | "pending" | "free" | "unpaid",
    includeArchived: false,
    registrationPeriod: "all" as "all" | "30" | "90" | "365",
  });
  const preferencePrefix = `qastart:admin-analytics:v1:${session?.user.id ?? "admin"}`;

  const load = useCallback(
    async (quiet = false) => {
      if (!session?.access_token) return;
      if (!quiet) setLoading(true);
      try {
        setAnalytics(
          await getAdminCourseAnalytics({
            data: {
              accessToken: session.access_token,
              filters: { ...filters, groupId: filters.groupId || null },
            },
          }),
        );
      } catch (error) {
        console.error("Не удалось загрузить аналитику курса", error);
        if (!quiet)
          toast.error(error instanceof Error ? error.message : "Не удалось загрузить аналитику");
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [session?.access_token, filters],
  );

  const loadFreeLessonAnalytics = useCallback(async () => {
    if (!session?.access_token) return;
    setFreeLessonLoading(true);
    try {
      setFreeLessonAnalytics(
        await getAdminFreeLessonAnalytics({
          data: { accessToken: session.access_token, days: freeLessonDays },
        }),
      );
    } catch (error) {
      console.error("Не удалось загрузить аналитику Free Lesson", error);
      toast.error(
        error instanceof Error ? error.message : "Не удалось загрузить аналитику Free Lesson",
      );
    } finally {
      setFreeLessonLoading(false);
    }
  }, [session?.access_token, freeLessonDays]);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  useEffect(() => {
    if (isAdmin && activeTab === "free-lesson") void loadFreeLessonAnalytics();
  }, [isAdmin, activeTab, loadFreeLessonAnalytics]);

  useAutoRefresh(() => load(true), { enabled: isAdmin && !loading });

  const filteredStudents = useMemo(() => {
    if (!analytics) return [];
    const result = filterAnalyticsStudentRows(analytics.students, {
      query: search,
      status: studentStatusFilter,
    });
    return result.sort((a, b) => {
      if (studentSort === "name") return a.name.localeCompare(b.name, "ru");
      if (studentSort === "progress") return b.completedLessons - a.completedLessons;
      return (b.idleDays ?? -1) - (a.idleDays ?? -1);
    });
  }, [analytics, search, studentSort, studentStatusFilter]);
  const filteredLessonQuestions = useMemo(() => {
    if (!analytics) return [];
    const query = questionSearch.trim().toLocaleLowerCase("ru");
    return analytics.lessonQuestionStats.filter(
      (question) =>
        (questionLesson === "all" || String(question.lessonDay) === questionLesson) &&
        (!query ||
          `${question.text} ${question.lessonTitle}`.toLocaleLowerCase("ru").includes(query)),
    );
  }, [analytics, questionLesson, questionSearch]);
  const filteredFinalQuestions = useMemo(() => {
    if (!analytics) return [];
    const query = questionSearch.trim().toLocaleLowerCase("ru");
    return analytics.questionStats.filter(
      (question) =>
        !query || `${question.topic} ${question.text}`.toLocaleLowerCase("ru").includes(query),
    );
  }, [analytics, questionSearch]);
  const selectedStudent =
    analytics?.students.find((student) => student.id === selectedStudentId) ?? null;
  const sortedLessons = useMemo(() => {
    if (!analytics) return [];
    return sortLessonsByCompletion
      ? [...analytics.lessonFunnel].sort((a, b) => {
          if (!a.started) return 1;
          if (!b.started) return -1;
          return a.completionPercent - b.completionPercent;
        })
      : analytics.lessonFunnel;
  }, [analytics, sortLessonsByCompletion]);

  const downloadAnalytics = () => {
    if (!analytics) return;
    const payload = buildAnalyticsExport(analytics);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `qa-start-analytics-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Выгрузка аналитики скачана");
  };

  if (loading && !analytics) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" /> Загружаем аналитику курса…
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <p className="font-semibold">Не удалось получить аналитику курса</p>
        <Button className="mt-4" variant="outline" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" /> Повторить
        </Button>
      </div>
    );
  }

  const { totals } = analytics;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Аналитика курса</h1>
          <p className="mt-1 text-muted-foreground">
            Прохождение, активность и результаты обучения студентов.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Обновлено {new Date(analytics.generatedAt).toLocaleString("ru-RU")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={downloadAnalytics}>
            <Download className="h-4 w-4" /> Скачать JSON
          </Button>
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Обновить
          </Button>
        </div>
      </div>
      {activeTab !== "free-lesson" && (
        <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Поток
            <select
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              value={filters.groupId}
              onChange={(event) =>
                setFilters((current) => ({ ...current, groupId: event.target.value }))
              }
            >
              <option value="">Все активные потоки</option>
              {(analytics.analyticsFilters?.groups ?? []).map(
                (group: { id: string; name: string }) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Период регистрации
            <select
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              value={filters.registrationPeriod}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  registrationPeriod: event.target.value as typeof current.registrationPeriod,
                }))
              }
            >
              <option value="all">За всё время</option>
              <option value="30">Последние 30 дней</option>
              <option value="90">Последние 90 дней</option>
              <option value="365">Последний год</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Статус оплаты
            <select
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              value={filters.paymentStatus}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  paymentStatus: event.target.value as typeof current.paymentStatus,
                }))
              }
            >
              <option value="all">Любой статус</option>
              <option value="paid">Оплачено</option>
              <option value="pending">Ожидает подтверждения</option>
              <option value="free">Бесплатный доступ</option>
              <option value="unpaid">Не оплачено</option>
            </select>
          </label>
          <label className="flex items-center gap-2 self-end rounded-lg border border-border px-3 py-2.5 text-sm">
            <input
              type="checkbox"
              checked={filters.includeArchived}
              onChange={(event) =>
                setFilters((current) => ({ ...current, includeArchived: event.target.checked }))
              }
            />
            Включить архивных студентов и потоки
          </label>
        </div>
      )}
      <nav
        aria-label="Разделы аналитики"
        className="flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-2 shadow-[var(--shadow-soft)]"
      >
        {[
          ["overview", "Обзор"],
          ["students", "Студенты"],
          ["lessons", "Уроки"],
          ["homework", "Домашние задания"],
          ["questions", "Вопросы и тесты"],
          ["free-lesson", "Free Lesson"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            aria-current={activeTab === id ? "page" : undefined}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${activeTab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {activeTab !== "free-lesson" && (
        <p className="-mt-4 text-xs text-muted-foreground">
          JSON включает сводную и индивидуальную статистику, а также ответы на опросы. Имена и
          логины студентов заменяются кодами; свободные текстовые ответы могут содержать личные
          данные — проверь их перед передачей ИИ.
        </p>
      )}

      {activeTab === "overview" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Всего студентов"
              value={totals.students}
              hint={`${totals.started} начали курс`}
              icon={Users}
              onClick={() => {
                setActiveTab("students");
                setStudentStatusFilter("all");
              }}
            />
            <MetricCard
              label="Начали обучение"
              value={`${totals.started} из ${totals.students}`}
              hint={
                totals.students
                  ? `${Math.round((totals.started / totals.students) * 100)}% от выборки`
                  : "Пока нет студентов"
              }
              icon={BookOpen}
              onClick={() => {
                setActiveTab("students");
                setStudentStatusFilter("started");
              }}
            />
            <MetricCard
              label="Активны за 7 дней"
              value={totals.activeLast7Days}
              hint={`${totals.inactiveAtLeast7Days} без активности 7+ дней`}
              icon={Activity}
              onClick={() => {
                setActiveTab("students");
                setStudentStatusFilter("active7d");
              }}
            />
            <MetricCard
              label="Завершили курс"
              value={`${totals.completed} · ${totals.completionPercent}%`}
              hint="Успешно сдали итоговый тест"
              icon={GraduationCap}
              onClick={() => {
                setActiveTab("students");
                setStudentStatusFilter("completed");
              }}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <section className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
              <div>
                <h2 className="text-lg font-bold">Воронка прохождения</h2>
                <p className="mt-1 text-sm text-muted-foreground">Этапы курса и итогового теста</p>
              </div>
              <ProgressRow label="Начали обучение" value={totals.started} total={totals.students} />
              <ProgressRow
                label="Прошли не менее половины уроков"
                value={totals.reachedHalf}
                total={totals.students}
              />
              <ProgressRow
                label="Завершили уроки 1–13"
                value={totals.completedLessons1To13}
                total={totals.students}
              />
              <ProgressRow
                label="Сдали итоговый тест и завершили курс"
                value={totals.completed}
                total={totals.students}
              />
            </section>

            <section className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
              <div>
                <h2 className="text-lg font-bold">Домашние задания и темп</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Дедлайнов нет. Статистика показывает время от завершения урока до первой отправки
                  ДЗ.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">ДЗ выдано</p>
                  <p className="mt-1 text-2xl font-bold">{totals.homeworkAssigned}</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-sm text-muted-foreground">Отправлено</p>
                  <p className="mt-1 text-2xl font-bold">{totals.homeworkSubmitted}</p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">Пока не отправлено</p>
                  <p className="mt-1 text-2xl font-bold">{totals.homeworkNotSubmitted}</p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">До первой отправки · медиана</p>
                  <p className="mt-1 text-2xl font-bold">
                    {formatHours(totals.medianHomeworkDelayHours)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">До первой отправки · среднее</p>
                  <p className="mt-1 text-2xl font-bold">
                    {formatHours(totals.averageHomeworkDelayHours)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">В тот же календарный день</p>
                  <p className="mt-1 text-2xl font-bold">{totals.homeworkSameCalendarDay}</p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">Приняты вручную</p>
                  <p className="mt-1 text-2xl font-bold">{totals.manualHomeworkApproved}</p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">Ждут проверки</p>
                  <p className="mt-1 text-2xl font-bold">{totals.manualHomeworkPending}</p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">Ждут ответа наставника</p>
                  <p className="mt-1 text-2xl font-bold">{totals.manualHomeworkAwaitingMentor}</p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">На доработке</p>
                  <p className="mt-1 text-2xl font-bold">{totals.manualHomeworkRejected}</p>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">SQL-практика завершена</p>
                  <p className="mt-1 text-2xl font-bold">{totals.sqlHomeworkCompleted}</p>
                </div>
              </div>
              <div className="rounded-xl border border-border p-4">
                <p className="text-sm font-semibold">Время до первой отправки</p>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
                  <p>
                    В тот же день: <strong>{totals.homeworkSameCalendarDay}</strong>
                  </p>
                  <p>
                    До 24 ч: <strong>{totals.homeworkUnder24Hours}</strong>
                  </p>
                  <p>
                    24–48 ч: <strong>{totals.homework24To48Hours}</strong>
                  </p>
                  <p>
                    48–72 ч: <strong>{totals.homework48To72Hours}</strong>
                  </p>
                  <p>
                    Более 72 ч: <strong>{totals.homeworkOver72Hours}</strong>
                  </p>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">{analytics.homeworkDelayNote}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border p-4">
                  <p className="text-sm text-muted-foreground">Медиана проверки наставником</p>
                  <p className="mt-1 font-semibold">
                    {formatHours(totals.medianMentorReviewHours)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    От первой отправки до решения
                  </p>
                </div>
              </div>
            </section>
          </div>
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">Прохождение уроков</h2>
                <p className="text-sm text-muted-foreground">Начали и завершили по каждому уроку</p>
              </div>
              <button
                type="button"
                className="text-sm font-semibold text-primary hover:underline"
                onClick={() => setActiveTab("lessons")}
              >
                Все уроки
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {analytics.lessonFunnel.slice(0, 6).map((lesson) => (
                <div key={lesson.lessonId} className="rounded-xl bg-muted/50 p-3">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="truncate font-medium">
                      {lesson.dayNumber}. {lesson.title}
                    </span>
                    <strong className="shrink-0 tabular-nums">
                      {lesson.started ? `${lesson.completionPercent}%` : "—"}
                    </strong>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${lesson.started ? lesson.completionPercent : 0}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Начали {lesson.started} · завершили {lesson.completed}
                  </p>
                </div>
              ))}
            </div>
          </section>
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <div>
              <h2 className="text-lg font-bold">Требует внимания</h2>
              <p className="text-sm text-muted-foreground">
                Показатели для выбранного состава студентов.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                [
                  "Без активности 7+ дней",
                  totals.inactiveAtLeast7Days,
                  () => {
                    setStudentStatusFilter("inactive7");
                    setActiveTab("students");
                  },
                ],
                [
                  "Без активности 14+ дней",
                  totals.inactiveAtLeast14Days,
                  () => {
                    setStudentStatusFilter("inactive14");
                    setActiveTab("students");
                  },
                ],
                [
                  "ДЗ ожидают проверки",
                  totals.manualHomeworkPending,
                  () => setActiveTab("homework"),
                ],
                [
                  "Ожидают ответа наставника",
                  totals.manualHomeworkAwaitingMentor,
                  () => setActiveTab("homework"),
                ],
                [
                  "Не приступили к обучению",
                  analytics.students.filter((student) => !student.firstActivityAt).length,
                  () => {
                    setStudentStatusFilter("not_started");
                    setActiveTab("students");
                  },
                ],
              ].map(([label, value, action]) => (
                <button
                  key={String(label)}
                  type="button"
                  onClick={action as () => void}
                  className="rounded-xl border border-border p-3 text-left hover:border-primary/50 hover:bg-primary/5"
                >
                  <span className="block text-xs text-muted-foreground">{String(label)}</span>
                  <strong className="mt-1 block text-2xl tabular-nums">{String(value)}</strong>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {activeTab === "homework" && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Выдано", totals.homeworkAssigned],
              ["Отправлено", totals.homeworkSubmitted],
              ["Не отправлено", totals.homeworkNotSubmitted],
              ["Принято", totals.manualHomeworkApproved + totals.sqlHomeworkCompleted],
              ["Ожидают проверки", totals.manualHomeworkPending],
              ["Ожидают ответа", totals.manualHomeworkAwaitingMentor],
              ["На доработке", totals.manualHomeworkRejected],
              ["SQL-практика", totals.sqlHomeworkCompleted],
              ["Среднее до первой отправки", formatHours(totals.averageHomeworkDelayHours)],
              ["Медиана до первой отправки", formatHours(totals.medianHomeworkDelayHours)],
              ["Медиана проверки наставником", formatHours(totals.medianMentorReviewHours)],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]"
              >
                <p className="text-xs text-muted-foreground">{String(label)}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{String(value)}</p>
              </div>
            ))}
          </section>
          <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] md:grid-cols-2">
            <div className="space-y-3">
              <h2 className="font-bold">Распределение времени до первой отправки</h2>
              {[
                ["До 24 ч", totals.homeworkUnder24Hours],
                ["24–48 ч", totals.homework24To48Hours],
                ["48–72 ч", totals.homework48To72Hours],
                ["Более 72 ч", totals.homeworkOver72Hours],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{String(label)}</span>
                    <strong>{String(value)}</strong>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${totals.homeworkSubmitted ? Math.min(100, (Number(value) / totals.homeworkSubmitted) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col justify-center rounded-xl bg-muted/50 p-4">
              <p className="text-sm text-muted-foreground">В тот же календарный день</p>
              <p className="text-3xl font-bold">{totals.homeworkSameCalendarDay}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Это подмножество категории «до 24 часов». Просроченных заданий нет: дедлайны не
                заданы.
              </p>
              <p className="mt-3 text-xs text-muted-foreground">{analytics.homeworkDelayNote}</p>
            </div>
          </section>
          <CollapsibleAnalyticsTable
            title="ДЗ по урокам"
            storageKey={`${preferencePrefix}:homework`}
            className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
            heading={
              <div>
                <h2 className="text-lg font-bold">ДЗ по урокам</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Считаются задания, уже открытые студентам по их индивидуальному расписанию.
                </p>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-3 pr-4 font-medium">Урок</th>
                    <th className="px-3 py-3 font-medium">Выдано</th>
                    <th className="px-3 py-3 font-medium">Отправлено</th>
                    <th className="px-3 py-3 font-medium">Не отправлено</th>
                    <th className="px-3 py-3 font-medium">Тот же день</th>
                    <th className="px-3 py-3 font-medium">&lt; 24 ч</th>
                    <th className="px-3 py-3 font-medium">24–48 ч</th>
                    <th className="px-3 py-3 font-medium">48–72 ч</th>
                    <th className="px-3 py-3 font-medium">&gt; 72 ч</th>
                    <th className="px-3 py-3 font-medium">Среднее / медиана</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.homeworkFunnel.map((item) => (
                    <tr key={item.lessonId} className="border-b last:border-0">
                      <td className="py-3 pr-4 font-semibold">
                        Урок {item.dayNumber} · {item.title}
                      </td>
                      <td className="px-3 py-3">{item.assigned}</td>
                      <td className="px-3 py-3">{item.submitted}</td>
                      <td className="px-3 py-3">{item.notSubmitted}</td>
                      <td className="px-3 py-3">{item.sameCalendarDay}</td>
                      <td className="px-3 py-3">{item.under24Hours}</td>
                      <td className="px-3 py-3">{item.hours24To48}</td>
                      <td className="px-3 py-3">{item.hours48To72}</td>
                      <td className="px-3 py-3">{item.over72Hours}</td>
                      <td className="px-3 py-3">
                        {formatHours(item.averageDelayHours)} / {formatHours(item.medianDelayHours)}
                      </td>
                    </tr>
                  ))}
                  {!analytics.homeworkFunnel.length && (
                    <tr>
                      <td colSpan={10} className="py-6 text-center text-muted-foreground">
                        Домашние задания пока не добавлены.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Категория «тот же день» является подмножеством «&lt; 24 ч».
            </p>
          </CollapsibleAnalyticsTable>
        </>
      )}

      {activeTab === "lessons" && (
        <>
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <div>
              <h2 className="text-lg font-bold">Завершение по урокам</h2>
              <p className="text-sm text-muted-foreground">
                Процент завершивших среди студентов, которые начали урок. Прочерк означает, что
                никто не начал.
              </p>
            </div>
            <div className="space-y-3">
              {sortedLessons.map((lesson) => (
                <div
                  key={lesson.lessonId}
                  className="grid gap-2 sm:grid-cols-[minmax(120px,1fr)_2fr_90px] sm:items-center"
                >
                  <span className="truncate text-sm">
                    {lesson.dayNumber}. {lesson.title}
                  </span>
                  <div className="h-3 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${lesson.started ? lesson.completionPercent : 0}%` }}
                    />
                  </div>
                  <span className="text-right text-sm tabular-nums">
                    {lesson.started ? `${lesson.completionPercent}%` : "—"}
                  </span>
                </div>
              ))}
            </div>
          </section>
          <CollapsibleAnalyticsTable
            title="Прохождение по урокам"
            storageKey={`${preferencePrefix}:lesson-progress`}
            className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
            heading={
              <div>
                <h2 className="text-lg font-bold">Прохождение по урокам</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  «Есть действие» — сохранённый прогресс, ответ, отправка ДЗ или попытка SQL. Это не
                  просмотры страниц.
                </p>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-3 pr-4 font-medium">Урок</th>
                    <th className="px-3 py-3 font-medium">Открыт по расписанию</th>
                    <th className="px-3 py-3 font-medium">Есть действие</th>
                    <th className="px-3 py-3 font-medium">Завершили из начавших</th>
                    <th className="px-3 py-3 font-medium">
                      <button
                        type="button"
                        onClick={() => setSortLessonsByCompletion((current) => !current)}
                        className="hover:text-primary"
                      >
                        {sortLessonsByCompletion ? "Доля завершения ↑" : "Доля завершения"}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLessons.map((lesson) => (
                    <tr key={lesson.lessonId} className="border-b last:border-0">
                      <td className="py-3 pr-4">
                        <span className="font-semibold">Урок {lesson.dayNumber}</span>
                        <span className="ml-2 text-muted-foreground">{lesson.title}</span>
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {lesson.available} / {totals.students}
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {lesson.started} / {totals.students}
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {lesson.completed} / {lesson.started}
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums">
                        {lesson.started ? `${lesson.completionPercent}%` : "—"}
                      </td>
                    </tr>
                  ))}
                  {!analytics.lessonFunnel.length && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-muted-foreground">
                        Уроки для анализа пока не добавлены.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CollapsibleAnalyticsTable>
        </>
      )}

      {activeTab === "questions" && (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Вопросы и тесты"
            className="flex gap-2 rounded-xl border border-border bg-card p-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={questionTab === "lesson"}
              onClick={() => setQuestionTab("lesson")}
              className={`rounded-lg px-4 py-2 text-sm ${questionTab === "lesson" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Вопросы уроков
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={questionTab === "final"}
              onClick={() => setQuestionTab("final")}
              className={`rounded-lg px-4 py-2 text-sm ${questionTab === "final" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Итоговый тест
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_240px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={questionSearch}
                onChange={(event) => setQuestionSearch(event.target.value)}
                placeholder="Найти вопрос"
                className="pl-9"
              />
            </div>
            {questionTab === "lesson" && (
              <select
                aria-label="Фильтр по уроку"
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                value={questionLesson}
                onChange={(event) => setQuestionLesson(event.target.value)}
              >
                <option value="all">Все уроки</option>
                {[
                  ...new Set(
                    analytics.lessonQuestionStats
                      .map((question) => question.lessonDay)
                      .filter((day): day is number => day !== null),
                  ),
                ]
                  .sort((a, b) => a - b)
                  .map((day) => (
                    <option key={day} value={day}>
                      Урок {day}
                    </option>
                  ))}
              </select>
            )}
          </div>
          {questionTab === "final" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <MetricCard
                label="Завершённые попытки"
                value={totals.finalQuizAttempts}
                hint="Сохранённые результаты теста"
                icon={CheckCircle2}
              />
              <MetricCard
                label="Завершили курс"
                value={`${totals.completed} из ${totals.students}`}
                hint="Успешно сдали итоговый тест"
                icon={GraduationCap}
              />
              <MetricCard
                label="Медиана времени"
                value={
                  totals.medianFinalQuizMinutes === null
                    ? "—"
                    : `${totals.medianFinalQuizMinutes} мин`
                }
                hint="Длительность завершённой попытки"
                icon={Clock3}
              />
            </div>
          )}
          {questionTab === "final" && (
            <CollapsibleAnalyticsTable
              title="Сложные вопросы итогового теста"
              storageKey={`${preferencePrefix}:final-quiz-questions`}
              className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
              heading={
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold">Сложные вопросы итогового теста</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Доля правильных ответов и самый частый неверный вариант. При числе показов
                      меньше 10 вывод предварительный.
                    </p>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    Аналитика ответов итогового теста
                  </span>
                </div>
              }
            >
              {analytics.questionStats.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="py-3 pr-4 font-medium">Тема / вопрос</th>
                        <th className="px-3 py-3 font-medium">Ответов</th>
                        <th className="px-3 py-3 font-medium">Верно</th>
                        <th className="px-3 py-3 font-medium">Частый неверный ответ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredFinalQuestions.map((question) => (
                        <tr key={question.id} className="border-b last:border-0">
                          <td className="py-3 pr-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                              {question.topic}
                            </p>
                            <p className="mt-1 max-w-xl">{question.text}</p>
                            <details className="mt-2 text-xs">
                              <summary className="cursor-pointer text-primary">
                                Распределение ответов
                              </summary>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {question.options.map((option, index) => (
                                  <span
                                    key={`${question.id}-${index}`}
                                    className={`rounded-lg px-2 py-1 ${option.correct ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200" : "bg-muted text-muted-foreground"}`}
                                  >
                                    {option.correct ? "Верный" : "Неверный"}: {option.text} ·{" "}
                                    {option.count} (
                                    {question.answered
                                      ? Math.round((option.count / question.answered) * 100)
                                      : 0}
                                    %)
                                  </span>
                                ))}
                              </div>
                            </details>
                            {question.answered < 10 && (
                              <span className="mt-1 inline-block text-xs text-muted-foreground">
                                Мало данных · ответили: {question.answered}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 tabular-nums">
                            {question.answered} / {question.seen}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`font-bold ${question.answered >= 10 && question.accuracyPercent < 50 ? "text-destructive" : "text-foreground"}`}
                            >
                              {question.accuracyPercent}%
                            </span>
                          </td>
                          <td className="max-w-64 px-3 py-3 text-muted-foreground">
                            {question.topWrongOption ?? "Нет неверных ответов"}
                          </td>
                        </tr>
                      ))}
                      {!filteredFinalQuestions.length && analytics.questionStats.length > 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-muted-foreground">
                            По запросу ничего не найдено.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">
                  {totals.finalQuizAttempts === 0
                    ? "Студенты пока не завершили итоговый тест."
                    : "В завершённых попытках пока нет сохранённых ответов."}
                </p>
              )}
              {analytics.topicStats.length > 0 && (
                <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                  {analytics.topicStats.map((topic) => (
                    <span key={topic.topic} className="rounded-full bg-muted px-3 py-1.5 text-xs">
                      {topic.topic}: <strong>{topic.accuracyPercent}%</strong> ({topic.seen})
                    </span>
                  ))}
                </div>
              )}
            </CollapsibleAnalyticsTable>
          )}

          {questionTab === "lesson" && (
            <CollapsibleAnalyticsTable
              title="Ответы на вопросы в уроках"
              storageKey={`${preferencePrefix}:lesson-answers`}
              className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
              heading={
                <div>
                  <h2 className="text-lg font-bold">Ответы на вопросы в уроках</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Сохраняется первый отправленный ответ каждого студента; показаны только агрегаты
                    без привязки к именам. При числе ответов меньше 10 вывод предварительный.
                  </p>
                </div>
              }
            >
              {analytics.lessonQuestionStats.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="py-3 pr-4 font-medium">Урок / вопрос</th>
                        <th className="px-3 py-3 font-medium">Ответили</th>
                        <th className="px-3 py-3 font-medium">Верно</th>
                        <th className="px-3 py-3 font-medium">Распределение ответов</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLessonQuestions.map((question) => (
                        <tr key={question.id} className="border-b align-top last:border-0">
                          <td className="py-3 pr-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                              {question.lessonDay
                                ? `Урок ${question.lessonDay}`
                                : question.lessonTitle}
                            </p>
                            <p className="mt-1 max-w-md">{question.text}</p>
                            {question.answered < 10 && (
                              <span className="mt-1 inline-block text-xs text-muted-foreground">
                                Мало данных · ответов: {question.answered}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 tabular-nums">{question.answered}</td>
                          <td className="px-3 py-3">
                            <span
                              className={`font-bold ${question.answered >= 10 && question.accuracyPercent < 50 ? "text-destructive" : "text-foreground"}`}
                            >
                              {question.accuracyPercent}%
                            </span>
                            <span className="ml-1 text-xs text-muted-foreground">
                              ({question.correct}/{question.answered})
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex max-w-xl flex-wrap gap-1.5">
                              {question.options.map((option, index) => (
                                <span
                                  key={`${question.id}-${index}`}
                                  className={`rounded-full px-2.5 py-1 text-xs ${
                                    option.correct || question.correctIndexes?.includes(index)
                                      ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                                      : "bg-muted text-muted-foreground"
                                  }`}
                                >
                                  {option.correct || question.correctIndexes?.includes(index)
                                    ? "Верный · "
                                    : "Неверный · "}
                                  {option.text}:{" "}
                                  <strong>
                                    {option.count} (
                                    {question.answered
                                      ? Math.round((option.count / question.answered) * 100)
                                      : 0}
                                    %)
                                  </strong>
                                </span>
                              ))}
                            </div>
                            {question.topWrongOption && (
                              <p className="mt-2 text-xs text-muted-foreground">
                                Частая ошибка: {question.topWrongOption}
                              </p>
                            )}
                          </td>
                        </tr>
                      ))}
                      {!filteredLessonQuestions.length &&
                        analytics.lessonQuestionStats.length > 0 && (
                          <tr>
                            <td colSpan={4} className="py-6 text-center text-muted-foreground">
                              По выбранным условиям вопросов нет.
                            </td>
                          </tr>
                        )}
                    </tbody>
                  </table>
                  {analytics.lessonQuestionStats.length > 30 && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Показаны 30 вопросов с наибольшей долей ошибок.
                    </p>
                  )}
                </div>
              ) : (
                <p className="rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">
                  Ответы начнут появляться здесь после того, как студенты отправят ответы на вопросы
                  в уроках.
                </p>
              )}
            </CollapsibleAnalyticsTable>
          )}
        </div>
      )}

      {activeTab === "free-lesson" && (
        <section className="space-y-5 rounded-2xl border border-primary/15 bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold">Free Lesson · лид-магнит</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Отдельная статистика публичного первого урока. Эти события не входят в аналитику
                курса.
              </p>
            </div>
            <div className="flex gap-2">
              <select
                aria-label="Период аналитики Free Lesson"
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                value={freeLessonDays}
                onChange={(event) => setFreeLessonDays(Number(event.target.value) as 7 | 30 | 90)}
              >
                <option value={7}>7 дней</option>
                <option value={30}>30 дней</option>
                <option value={90}>90 дней</option>
              </select>
              <Button
                variant="outline"
                onClick={() => void loadFreeLessonAnalytics()}
                disabled={freeLessonLoading}
              >
                <RefreshCw className={`h-4 w-4 ${freeLessonLoading ? "animate-spin" : ""}`} />{" "}
                Обновить
              </Button>
            </div>
          </div>
          {freeLessonLoading && !freeLessonAnalytics ? (
            <div className="flex items-center gap-2 rounded-xl bg-muted/50 p-5 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Загружаем отдельную статистику Free
              Lesson…
            </div>
          ) : freeLessonAnalytics ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
                <MetricCard
                  label="Открытий страницы"
                  value={freeLessonAnalytics.pageViews}
                  hint="Всего просмотров страницы"
                  icon={Eye}
                />
                <MetricCard
                  label="Уникальные сессии"
                  value={freeLessonAnalytics.visits}
                  hint="Сессии с аналитическим согласием"
                  icon={Activity}
                />
                <MetricCard
                  label="Начали урок"
                  value={freeLessonAnalytics.starts}
                  hint={
                    freeLessonAnalytics.visits
                      ? `${Math.round((freeLessonAnalytics.starts / freeLessonAnalytics.visits) * 100)}% от посетителей`
                      : "Пока нет посещений"
                  }
                  icon={BookOpen}
                />
                <MetricCard
                  label="Отвечали на вопросы"
                  value={freeLessonAnalytics.answerVisitors}
                  hint={`${freeLessonAnalytics.answers} отправленных ответов`}
                  icon={CheckCircle2}
                />
                <MetricCard
                  label="Завершили урок"
                  value={freeLessonAnalytics.completions}
                  hint={
                    freeLessonAnalytics.starts
                      ? `${Math.round((freeLessonAnalytics.completions / freeLessonAnalytics.starts) * 100)}% от начавших`
                      : "Пока никто не начал"
                  }
                  icon={GraduationCap}
                />
                <MetricCard
                  label="Открыли регистрацию"
                  value={freeLessonAnalytics.registrationClicks}
                  hint="Нажали финальную кнопку"
                  icon={ArrowRight}
                />
                <MetricCard
                  label="Увидели акцию"
                  value={freeLessonAnalytics.promotionViews}
                  hint="Показалось окно скидки"
                  icon={Eye}
                />
                <MetricCard
                  label="Применили скидку"
                  value={freeLessonAnalytics.promotionClaims}
                  hint="Нажали «Получить скидку»"
                  icon={CheckCircle2}
                />
              </div>
              {freeLessonAnalytics.campaigns.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <div className="border-b px-4 py-3 font-bold">Источники переходов</div>
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-muted-foreground">
                        <th className="px-3 py-2">UTM source</th>
                        <th className="px-3 py-2">Medium</th>
                        <th className="px-3 py-2">Campaign</th>
                        <th className="px-3 py-2">Открытий</th>
                        <th className="px-3 py-2">Сессий</th>
                      </tr>
                    </thead>
                    <tbody>
                      {freeLessonAnalytics.campaigns.map((campaign) => (
                        <tr
                          key={`${campaign.source}-${campaign.medium}-${campaign.campaign}`}
                          className="border-b last:border-0"
                        >
                          <td className="px-3 py-2">{campaign.source}</td>
                          <td className="px-3 py-2">{campaign.medium}</td>
                          <td className="px-3 py-2">{campaign.campaign}</td>
                          <td className="px-3 py-2 tabular-nums">{campaign.views}</td>
                          <td className="px-3 py-2 tabular-nums">{campaign.visitors}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {freeLessonAnalytics.answerChoices.length > 0 && (
                <div className="rounded-xl border border-border p-4">
                  <h3 className="font-bold">Выборы в вопросах</h3>
                  <div className="mt-3 space-y-3">
                    {freeLessonAnalytics.answerChoices.map((question) => (
                      <div key={question.eventKey} className="rounded-lg bg-muted/40 p-3">
                        <p className="text-sm font-semibold">{question.question}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {question.choices.map((choice) => (
                            <span
                              key={choice.choice}
                              className="rounded-full border bg-background px-3 py-1 text-xs"
                            >
                              {choice.label}: {choice.count}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-muted-foreground">
                      <th className="px-3 py-2">Посетитель</th>
                      <th className="px-3 py-2">Действие</th>
                      <th className="px-3 py-2">Детали</th>
                      <th className="px-3 py-2">Время</th>
                    </tr>
                  </thead>
                  <tbody>
                    {freeLessonAnalytics.recentEvents.map((event, index) => (
                      <tr
                        key={`${event.visitor}-${event.createdAt}-${index}`}
                        className="border-b last:border-0"
                      >
                        <td className="px-3 py-2 font-mono text-xs">{event.visitor}</td>
                        <td className="px-3 py-2">{event.event}</td>
                        <td className="px-3 py-2">
                          {event.detail
                            ? `${event.question ?? "Ответ"}: ${event.choiceLabels.join(" · ")}`
                            : event.eventKey
                              ? `Вопрос ${event.eventKey.slice(0, 8)}`
                              : "—"}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {formatCourseDateTime(event.createdAt)}
                        </td>
                      </tr>
                    ))}
                    {!freeLessonAnalytics.recentEvents.length && (
                      <tr>
                        <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">
                          Пока нет событий за выбранный период.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                Код посетителя — случайный идентификатор сессии, события сохраняются при согласии на
                аналитику. Имя, почта, IP-адрес и ответы на свободный текст не собираются. Показаны
                последние 100 действий.
              </p>
            </>
          ) : (
            <p className="rounded-xl bg-muted/50 p-5 text-sm text-muted-foreground">
              Статистика Free Lesson пока не загружена.
            </p>
          )}
        </section>
      )}

      {activeTab === "students" && (
        <CollapsibleAnalyticsTable
          title="Активность студентов"
          storageKey={`${preferencePrefix}:student-activity`}
          className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
          heading={
            <div>
              <h2 className="text-lg font-bold">Активность студентов</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Прогресс, тест, ДЗ и давность последнего сохранённого действия
              </p>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Найти студента"
                  className="pl-9"
                />
              </div>
              <select
                aria-label="Статус обучения"
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                value={studentStatusFilter}
                onChange={(event) => setStudentStatusFilter(event.target.value)}
              >
                <option value="all">Все статусы</option>
                <option value="started">Начали обучение</option>
                <option value="not_started">Не начал обучение</option>
                <option value="active7d">Активен за 7 дней</option>
                <option value="inactive7">Неактивен 7+ дней</option>
                <option value="inactive14">Неактивен 14+ дней</option>
                <option value="completed">Завершил курс</option>
              </select>
              <select
                aria-label="Сортировка студентов"
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                value={studentSort}
                onChange={(event) => setStudentSort(event.target.value)}
              >
                <option value="idle">Сначала давно неактивных</option>
                <option value="progress">По прогрессу</option>
                <option value="name">По имени</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1180px] text-left text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-3 pr-4 font-medium">Студент</th>
                    <th className="px-3 py-3 font-medium">Регистрация</th>
                    <th className="px-3 py-3 font-medium">Уроки</th>
                    <th className="px-3 py-3 font-medium">Старт / день</th>
                    <th className="px-3 py-3 font-medium">Итоговый тест</th>
                    <th className="px-3 py-3 font-medium">ДЗ: принято / проверка / ответ</th>
                    <th className="px-3 py-3 font-medium">ДЗ: отправлено / не отправлено</th>
                    <th className="px-3 py-3 font-medium">Задержка ДЗ: среднее / медиана</th>
                    <th className="px-3 py-3 font-medium">Нет активности</th>
                    <th className="px-3 py-3 font-medium">Дней от первого действия до сдачи</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((student) => (
                    <tr key={student.id} className="border-b last:border-0">
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          className="text-left font-semibold text-primary hover:underline"
                          onClick={() => setSelectedStudentId(student.id)}
                        >
                          {student.name}
                        </button>
                        <p className="text-xs text-muted-foreground">
                          {student.login || "Логин не указан"}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {student.groupName} ·{" "}
                          {student.paymentStatus === "paid"
                            ? "Оплачено"
                            : student.paymentStatus === "pending"
                              ? "Оплата ожидает подтверждения"
                              : student.paymentStatus === "free"
                                ? "Бесплатный доступ"
                                : "Не оплачено"}
                          {student.archivedAt ? " · Архив" : ""}
                        </p>
                        <span
                          className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs ${getStudentStatus(student) === "completed" ? "bg-emerald-100 text-emerald-800" : getStudentStatus(student).startsWith("inactive") ? "bg-amber-100 text-amber-900" : "bg-muted text-muted-foreground"}`}
                        >
                          {
                            (
                              {
                                not_started: "Не начал обучение",
                                studying: "Обучается",
                                inactive7: "Неактивен 7+ дней",
                                inactive14: "Неактивен 14+ дней",
                                completed: "Завершил курс",
                              } as Record<string, string>
                            )[getStudentStatus(student)]
                          }
                        </span>
                        {student.homeworkSnapshots.some((item) => item.assigned) && (
                          <details className="mt-2 max-w-72 text-xs">
                            <summary className="cursor-pointer text-primary">
                              Время сдачи по каждому ДЗ
                            </summary>
                            <div className="mt-2 space-y-2">
                              {student.homeworkSnapshots
                                .filter((item) => item.assigned)
                                .map((item) => (
                                  <div key={item.lessonId} className="rounded-lg bg-muted/60 p-2">
                                    <p className="font-semibold">Урок {item.dayNumber}</p>
                                    <p>
                                      Открыт:{" "}
                                      {item.lessonAvailableAt
                                        ? formatDate(item.lessonAvailableAt)
                                        : "—"}
                                    </p>
                                    <p>
                                      Пройден:{" "}
                                      {item.lessonCompletedAt
                                        ? formatCourseDateTime(item.lessonCompletedAt)
                                        : "—"}
                                    </p>
                                    <p>
                                      Первая отправка:{" "}
                                      {item.firstSubmittedAt
                                        ? formatCourseDateTime(item.firstSubmittedAt)
                                        : "не отправлено"}
                                    </p>
                                    <p>
                                      Последняя отправка:{" "}
                                      {item.lastSubmittedAt
                                        ? formatCourseDateTime(item.lastSubmittedAt)
                                        : "—"}
                                    </p>
                                    <p>Интервал после урока: {formatHours(item.delayHours)}</p>
                                  </div>
                                ))}
                            </div>
                          </details>
                        )}
                      </td>
                      <td className="px-3 py-3">{formatDate(student.registeredAt)}</td>
                      <td className="px-3 py-3 tabular-nums">
                        {student.completedLessons} / {student.totalLessons}
                      </td>
                      <td className="px-3 py-3">
                        {student.courseStartAt
                          ? `${formatDate(student.courseStartAt)} · день ${student.currentDay} · уроков открыто: ${student.availableLessonCount}`
                          : "Не назначен"}
                      </td>
                      <td className="px-3 py-3">
                        {student.passedCourse ? (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Сдан · {student.bestQuizPercent}%
                          </span>
                        ) : student.quizAttempts ? (
                          `Попыток: ${student.quizAttempts}`
                        ) : (
                          "Не начинал"
                        )}
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {student.approvedHomework} / {student.pendingHomework} /{" "}
                        {student.awaitingMentorHomework}
                        {student.rejectedHomework
                          ? ` · на доработке: ${student.rejectedHomework}`
                          : ""}
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {student.homeworkMetrics.submitted} / {student.homeworkMetrics.notSubmitted}{" "}
                        из {student.homeworkMetrics.assigned}
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {formatHours(student.homeworkMetrics.averageDelayHours)} /{" "}
                        {formatHours(student.homeworkMetrics.medianDelayHours)}
                      </td>
                      <td className="px-3 py-3">
                        {student.idleDays === null
                          ? "Нет событий"
                          : student.idleDays === 0
                            ? "Сегодня"
                            : `${student.idleDays} дн.`}
                      </td>
                      <td className="px-3 py-3">
                        {!student.passedCourse || student.elapsedDays === null
                          ? "—"
                          : `${student.elapsedDays} дн.`}
                      </td>
                    </tr>
                  ))}
                  {!filteredStudents.length && (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-muted-foreground">
                        Ничего не найдено
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Время «путь до результата» — календарный интервал между первым сохранённым действием и
              завершением (или последним действием), это не активное время за экраном.
            </p>
          </div>
        </CollapsibleAnalyticsTable>
      )}

      <Sheet
        open={Boolean(selectedStudent)}
        onOpenChange={(open) => !open && setSelectedStudentId(null)}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl">
          {selectedStudent && (
            <>
              <SheetHeader className="mb-5 pr-8">
                <SheetTitle>{selectedStudent.name}</SheetTitle>
                <SheetDescription>
                  {selectedStudent.login || "Логин не указан"} · {selectedStudent.groupName} ·{" "}
                  {selectedStudent.paymentStatus === "paid"
                    ? "Оплачено"
                    : selectedStudent.paymentStatus === "pending"
                      ? "Ожидает подтверждения оплаты"
                      : selectedStudent.paymentStatus === "free"
                        ? "Бесплатный доступ"
                        : "Не оплачено"}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-5 text-sm">
                <section className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-muted/60 p-3">
                    <p className="text-muted-foreground">Регистрация</p>
                    <strong>{formatMaybeCourseDateTime(selectedStudent.registeredAt)}</strong>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3">
                    <p className="text-muted-foreground">Старт обучения</p>
                    <strong>{formatMaybeCourseDateTime(selectedStudent.courseStartAt)}</strong>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3">
                    <p className="text-muted-foreground">Уроки завершены</p>
                    <strong>
                      {selectedStudent.completedLessons} / {selectedStudent.totalLessons}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3">
                    <p className="text-muted-foreground">Последняя активность</p>
                    <strong>
                      {selectedStudent.lastActivityAt
                        ? formatCourseDateTime(selectedStudent.lastActivityAt)
                        : "Нет событий"}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3">
                    <p className="text-muted-foreground">Итоговый тест</p>
                    <strong>
                      {selectedStudent.passedCourse
                        ? `Сдан · ${selectedStudent.bestQuizPercent}%`
                        : selectedStudent.quizAttempts
                          ? `Попыток: ${selectedStudent.quizAttempts}`
                          : "Не начинал"}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3">
                    <p className="text-muted-foreground">Путь до результата</p>
                    <strong>
                      {selectedStudent.elapsedDays === null
                        ? "—"
                        : `${selectedStudent.elapsedDays} дн.`}
                    </strong>
                  </div>
                </section>
                <section className="rounded-xl border border-border p-4">
                  <h3 className="font-semibold">Домашние задания</h3>
                  <p className="mt-1 text-muted-foreground">
                    Принято {selectedStudent.approvedHomework} · ожидают проверки{" "}
                    {selectedStudent.pendingHomework} · ожидают ответа{" "}
                    {selectedStudent.awaitingMentorHomework} · на доработке{" "}
                    {selectedStudent.rejectedHomework}
                  </p>
                  <p className="mt-1">
                    Первая отправка: среднее{" "}
                    {formatHours(selectedStudent.homeworkMetrics.averageDelayHours)} · медиана{" "}
                    {formatHours(selectedStudent.homeworkMetrics.medianDelayHours)}
                  </p>
                  <div className="mt-3 space-y-2">
                    {selectedStudent.homeworkSnapshots
                      .filter((item) => item.assigned)
                      .map((item) => (
                        <div key={item.lessonId} className="rounded-lg bg-muted/50 p-3">
                          <strong>Урок {item.dayNumber}</strong>
                          <p>
                            Открыт: {formatMaybeCourseDateTime(item.lessonAvailableAt)} · завершён:{" "}
                            {formatMaybeCourseDateTime(item.lessonCompletedAt)}
                          </p>
                          <p>
                            Первая отправка: {formatMaybeCourseDateTime(item.firstSubmittedAt)} ·
                            последняя: {formatMaybeCourseDateTime(item.lastSubmittedAt)}
                          </p>
                          <p>До отправки: {formatHours(item.delayHours)}</p>
                        </div>
                      ))}
                  </div>
                </section>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
