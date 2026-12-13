/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Users,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import {
  formatMoscowDateTime,
  fromMoscowDatetimeLocal,
  toMoscowDatetimeLocal,
} from "@/lib/moscow-time";
import { buildConsultationSlotPreview } from "@/lib/meeting-schedule";
import {
  adminBookConsultation,
  archiveAdminMeeting,
  cancelAdminMeeting,
  createAdminConsultationSlots,
  listAdminMeetingWorkspace,
  saveAdminMeeting,
  setAdminConsultationSlot,
  updateAdminConsultation,
  updateAdminConsultationSettings,
} from "@/server/meetings.functions";

export const Route = createFileRoute("/admin/meetings")({ component: AdminMeetings });

type Workspace = Awaited<ReturnType<typeof listAdminMeetingWorkspace>>;
type Meeting = Workspace["meetings"][number];
type Slot = Workspace["slots"][number];
type Booking = Workspace["consultations"][number];
type Group = Workspace["groups"][number];
type Student = Workspace["students"][number];
type View = "overview" | "calendar" | "groups" | "consultations";
type CalendarMode = "day" | "week" | "month";

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const RUSSIAN_DAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

function moscowDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function addCalendarDays(key: string, count: number) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
function weekdayFor(key: string) {
  return new Date(`${key}T12:00:00Z`).getUTCDay();
}
function formatDay(
  key: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) {
  return new Intl.DateTimeFormat("ru-RU", { ...options, timeZone: "Europe/Moscow" }).format(
    new Date(`${key}T12:00:00Z`),
  );
}
function startOfWeek(key: string) {
  const weekday = weekdayFor(key);
  return addCalendarDays(key, -(weekday === 0 ? 6 : weekday - 1));
}
function displayTime(value: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
function eventTone(kind: string) {
  if (kind === "group") return "border-sky-200 bg-sky-50 text-sky-800";
  if (kind === "booked") return "border-violet-200 bg-violet-50 text-violet-800";
  if (kind === "closed") return "border-slate-200 bg-slate-100 text-slate-600";
  if (kind === "cancelled") return "border-rose-200 bg-rose-50 text-rose-700";
  if (kind === "completed") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  return "border-emerald-200 bg-emerald-50 text-emerald-800";
}
function slotDate(slot: Slot) {
  return toMoscowDatetimeLocal(slot.starts_at).slice(0, 10);
}
function slotStartMinutes(slot: Slot) {
  const local = toMoscowDatetimeLocal(slot.starts_at).slice(11, 16).split(":").map(Number);
  return local[0] * 60 + local[1];
}
function bookedSlotIds(bookings: Booking[]) {
  return new Set(
    bookings.filter((booking) => booking.status === "booked").map((booking) => booking.slot_id),
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  tone = "text-primary",
}: {
  icon: any;
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <div className="rounded-2xl border border-primary/15 bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft ${tone}`}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="font-display text-2xl font-extrabold">{value}</p>
        </div>
      </div>
    </div>
  );
}

function AdminMeetings() {
  const { session, isAdmin } = useAuth();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>("overview");
  const [calendarMode, setCalendarMode] = useState<CalendarMode>("week");
  const [calendarDate, setCalendarDate] = useState(moscowDateKey());
  const [meetingDraft, setMeetingDraft] = useState<Partial<Meeting> | null>(null);
  const [slotsOpen, setSlotsOpen] = useState(false);
  const [slotDraft, setSlotDraft] = useState<Slot | null>(null);
  const [eventDetail, setEventDetail] = useState<any>(null);
  const [bookingDraft, setBookingDraft] = useState({ studentId: "", slotId: "", topic: "" });
  const [bookingOpen, setBookingOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [consultStatusFilter, setConsultStatusFilter] = useState("all");
  const [consultGroupFilter, setConsultGroupFilter] = useState("all");
  const [consultDateFrom, setConsultDateFrom] = useState("");
  const [consultDateTo, setConsultDateTo] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    async (quiet = false) => {
      if (!session?.access_token) return;
      if (!quiet) setLoading(true);
      try {
        setWorkspace(
          await listAdminMeetingWorkspace({ data: { accessToken: session.access_token } }),
        );
      } catch (error) {
        if (!quiet)
          toast.error(error instanceof Error ? error.message : "Не удалось загрузить расписание");
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [session?.access_token],
  );
  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  useAutoRefresh(() => load(true), {
    enabled: isAdmin && !loading && !meetingDraft && !slotsOpen && !bookingOpen && !eventDetail,
  });

  const meetings = workspace?.meetings ?? [];
  const slots = workspace?.slots ?? [];
  const consultations = workspace?.consultations ?? [];
  const groups = workspace?.groups ?? [];
  const students = workspace?.students ?? [];
  const bookedIds = bookedSlotIds(consultations);
  const now = Date.now();
  const upcomingGroups = meetings.filter(
    (meeting) =>
      meeting.status === "scheduled" &&
      !meeting.archived_at &&
      meeting.starts_at &&
      Date.parse(meeting.starts_at) >= now,
  );
  const futureBookings = consultations.filter(
    (booking) =>
      booking.status === "booked" && Date.parse(booking.consultation_slots.starts_at) >= now,
  );
  const freeSlots = slots.filter(
    (slot) => !slot.is_closed && !bookedIds.has(slot.id) && Date.parse(slot.starts_at) >= now,
  );
  const completed = consultations.filter((booking) => booking.status === "completed");

  async function saveMeeting() {
    if (!session?.access_token || !meetingDraft) return;
    setSaving(true);
    try {
      await saveAdminMeeting({
        data: {
          accessToken: session.access_token,
          id: meetingDraft.id ?? null,
          title: meetingDraft.title ?? "",
          description: meetingDraft.description ?? "",
          meetingUrl: meetingDraft.meeting_url ?? "",
          recordingUrl: meetingDraft.recording_url ?? "",
          startsAt: meetingDraft.starts_at ?? null,
          durationMinutes: meetingDraft.duration_minutes ?? 60,
          isPublished: meetingDraft.is_published ?? false,
          groupIds: (meetingDraft as any).groupIds ?? [],
          studentIds: (meetingDraft as any).studentIds ?? [],
        },
      });
      toast.success("Групповая встреча сохранена");
      setMeetingDraft(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить встречу");
    } finally {
      setSaving(false);
    }
  }

  async function doArchive(meeting: Meeting) {
    if (!session?.access_token) return;
    try {
      await archiveAdminMeeting({ data: { accessToken: session.access_token, id: meeting.id } });
      toast.success("Встреча перемещена в архив");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось архивировать встречу");
    }
  }
  async function doCancel(meeting: Meeting) {
    if (!session?.access_token) return;
    try {
      await cancelAdminMeeting({ data: { accessToken: session.access_token, id: meeting.id } });
      toast.success("Встреча отменена");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отменить встречу");
    }
  }

  function openSlotsAt(date: string, time: string) {
    const startsAt = fromMoscowDatetimeLocal(`${date}T${time}`);
    if (!startsAt) return;
    setSlotDraft({ id: "", starts_at: startsAt, ends_at: startsAt, is_closed: false } as Slot);
    setCalendarDate(date);
    setSlotsOpen(true);
  }

  const filteredBookings = consultations.filter((booking) => {
    const text =
      `${booking.student?.full_name ?? ""} ${booking.student?.login ?? ""} ${booking.topic ?? ""}`.toLowerCase();
    const studentGroup = groups.find((group: any) =>
      group.group_students?.some((row: any) => row.student_id === booking.student_id),
    );
    const day = toMoscowDatetimeLocal(booking.consultation_slots.starts_at).slice(0, 10);
    return (
      text.includes(query.toLowerCase()) &&
      (consultStatusFilter === "all" || booking.status === consultStatusFilter) &&
      (consultGroupFilter === "all" || studentGroup?.id === consultGroupFilter) &&
      (!consultDateFrom || day >= consultDateFrom) &&
      (!consultDateTo || day <= consultDateTo)
    );
  });

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
            Встречи и консультации
          </h1>
          <p className="mt-1 text-muted-foreground">
            Управляйте расписанием, групповыми встречами и индивидуальными консультациями.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="hero"
            onClick={() =>
              setMeetingDraft({
                title: "",
                description: "",
                starts_at:
                  fromMoscowDatetimeLocal(`${addCalendarDays(moscowDateKey(), 1)}T17:00`) ?? null,
                duration_minutes: 60,
                is_published: true,
                meeting_url: "",
                recording_url: "",
                groupIds: [],
                studentIds: [],
              } as any)
            }
          >
            <Plus className="h-4 w-4" /> Групповая встреча
          </Button>
          <Button variant="outline" onClick={() => setSlotsOpen(true)}>
            <Plus className="h-4 w-4" /> Открыть слоты
          </Button>
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Обновить
          </Button>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={CalendarDays}
          label="Предстоящие групповые встречи"
          value={upcomingGroups.length}
        />
        <Stat
          icon={Users}
          label="Забронированные консультации"
          value={futureBookings.length}
          tone="text-violet-600"
        />
        <Stat
          icon={Clock3}
          label="Свободные слоты"
          value={freeSlots.length}
          tone="text-emerald-600"
        />
        <Stat
          icon={Check}
          label="Проведено консультаций"
          value={completed.length}
          tone="text-sky-600"
        />
      </section>

      <div
        className="flex gap-1 overflow-x-auto border-b border-border"
        role="tablist"
        aria-label="Раздел встреч"
      >
        {(
          [
            ["overview", "Обзор"],
            ["calendar", "Календарь"],
            ["groups", "Групповые встречи"],
            ["consultations", "Индивидуальные консультации"],
          ] as [View, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={`shrink-0 rounded-t-xl px-4 py-3 text-sm font-semibold transition-colors ${view === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-primary-soft hover:text-primary"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && !workspace ? (
        <div className="flex justify-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : null}
      {!loading && workspace && view === "overview" && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.9fr)]">
          <CalendarPanel
            meetings={meetings}
            slots={slots}
            consultations={consultations}
            bookedIds={bookedIds}
            mode="week"
            date={calendarDate}
            onDate={setCalendarDate}
            onMode={setCalendarMode}
            onClickCell={openSlotsAt}
            onEvent={setEventDetail}
            compact
          />
          <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Ближайшие встречи</h2>
              <button
                className="text-sm font-semibold text-primary"
                onClick={() => setView("consultations")}
              >
                Все
              </button>
            </div>
            {upcomingGroups.length + futureBookings.length === 0 ? (
              <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
                Пока нет запланированных встреч.
              </p>
            ) : (
              <div className="space-y-2">
                {[
                  ...upcomingGroups.map((meeting) => ({
                    kind: "group",
                    id: meeting.id,
                    title: meeting.title,
                    starts: meeting.starts_at!,
                    subtitle: "Групповая встреча",
                  })),
                  ...futureBookings.map((booking) => ({
                    kind: "booked",
                    id: booking.id,
                    title: booking.student?.full_name ?? "Консультация",
                    starts: booking.consultation_slots.starts_at,
                    subtitle: booking.topic || "Индивидуальная консультация",
                  })),
                ]
                  .sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts))
                  .slice(0, 7)
                  .map((event) => (
                    <button
                      key={event.id}
                      onClick={() => setEventDetail(event)}
                      className={`w-full rounded-xl border p-3 text-left ${eventTone(event.kind)}`}
                    >
                      <div className="font-semibold">{event.title}</div>
                      <div className="mt-1 text-xs">
                        {formatMoscowDateTime(event.starts)} · {event.subtitle}
                      </div>
                    </button>
                  ))}
              </div>
            )}
            <div className="mt-5 border-t border-border pt-4">
              <h3 className="font-bold">Групповые встречи</h3>
              <div className="mt-2 space-y-2">
                {upcomingGroups.slice(0, 3).map((meeting) => (
                  <div
                    key={meeting.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm"
                  >
                    <span className="truncate">{meeting.title}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {meeting.starts_at ? displayTime(meeting.starts_at) : "Дата не задана"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {!loading && workspace && view === "calendar" && (
        <CalendarPanel
          meetings={meetings}
          slots={slots}
          consultations={consultations}
          bookedIds={bookedIds}
          mode={calendarMode}
          date={calendarDate}
          onDate={setCalendarDate}
          onMode={setCalendarMode}
          onClickCell={openSlotsAt}
          onEvent={setEventDetail}
        />
      )}

      {!loading && workspace && view === "groups" && (
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <div>
              <h2 className="text-lg font-extrabold">Групповые встречи</h2>
              <p className="text-sm text-muted-foreground">
                Расписание, потоки и видимость для студентов.
              </p>
            </div>
            <Button
              variant="hero"
              onClick={() =>
                setMeetingDraft({
                  title: "",
                  description: "",
                  starts_at: null,
                  duration_minutes: 60,
                  is_published: true,
                  meeting_url: "",
                  recording_url: "",
                  groupIds: [],
                  studentIds: [],
                } as any)
              }
            >
              <Plus className="h-4 w-4" /> Создать встречу
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  {[
                    "Название",
                    "Поток",
                    "Дата и время",
                    "Участники",
                    "Статус",
                    "Видимость / запись",
                    "Действия",
                  ].map((header) => (
                    <th key={header} className="px-4 py-3">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {meetings
                  .filter((meeting) => !meeting.archived_at)
                  .map((meeting) => {
                    const selectedGroups = groups.filter((group) =>
                      (meeting as any).groupIds?.includes(group.id),
                    );
                    const participantIds = new Set([
                      ...((meeting as any).studentIds ?? []),
                      ...selectedGroups.flatMap((group: any) =>
                        (group.group_students ?? []).map((row: any) => row.student_id),
                      ),
                    ]);
                    const status =
                      meeting.status === "cancelled"
                        ? "Отменена"
                        : meeting.starts_at && Date.parse(meeting.starts_at) < Date.now()
                          ? "Проведена"
                          : "Запланирована";
                    return (
                      <tr key={meeting.id} className="align-middle">
                        <td className="px-4 py-3">
                          <div className="font-semibold">{meeting.title}</div>
                          <div className="mt-0.5 max-w-xs truncate text-xs text-muted-foreground">
                            {meeting.description || "Без описания"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {selectedGroups.length
                            ? selectedGroups.map((group: any) => group.name).join(", ")
                            : "Все студенты"}
                        </td>
                        <td className="px-4 py-3">{formatMoscowDateTime(meeting.starts_at)}</td>
                        <td className="px-4 py-3">{participantIds.size}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === "Отменена" ? "bg-rose-100 text-rose-800" : status === "Проведена" ? "bg-slate-100 text-slate-700" : "bg-sky-100 text-sky-800"}`}
                          >
                            {status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {meeting.is_published ? "Видна студентам" : "Скрыта"}
                          {meeting.recording_url ? (
                            <div className="text-xs text-primary">Запись добавлена</div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setMeetingDraft({
                                  ...meeting,
                                  groupIds: (meeting as any).groupIds ?? [],
                                  studentIds: (meeting as any).studentIds ?? [],
                                } as any)
                              }
                            >
                              Изменить
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Архивировать встречу"
                              onClick={() => void doArchive(meeting)}
                            >
                              <Archive className="h-4 w-4" />
                            </Button>
                            {meeting.status !== "cancelled" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Отменить встречу"
                                onClick={() => void doCancel(meeting)}
                              >
                                <X className="h-4 w-4 text-destructive" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                {meetings.filter((meeting) => !meeting.archived_at).length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                      Групповых встреч пока нет. Создайте первую встречу.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!loading && workspace && view === "consultations" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold">Правила консультаций</h2>
                <p className="text-sm text-muted-foreground">
                  Настройки применяются к платному полному курсу.
                </p>
              </div>
              <SettingsEditor
                accessToken={session?.access_token ?? ""}
                settings={workspace.settings}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              <span>
                Консультаций на курс: <b>{workspace.settings.consultations_per_course}</b>
              </span>
              <span>
                Длительность: <b>{workspace.settings.duration_minutes} мин</b>
              </span>
              <span>
                Отмена / перенос: <b>за {workspace.settings.cancellation_notice_hours} ч.</b>
              </span>
            </div>
          </section>
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
              <div>
                <h2 className="text-lg font-extrabold">Индивидуальные консультации</h2>
                <p className="text-sm text-muted-foreground">
                  Записи студентов, переносы, статус и ссылка на встречу.
                </p>
              </div>
              <Button
                variant="hero"
                onClick={() => {
                  setBookingDraft({ studentId: "", slotId: "", topic: "" });
                  setBookingOpen(true);
                }}
              >
                <Plus className="h-4 w-4" /> Назначить вручную
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 border-b border-border p-4">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Поиск по студенту или теме"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <select
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={consultGroupFilter}
                onChange={(event) => setConsultGroupFilter(event.target.value)}
              >
                <option value="all">Все потоки</option>
                {groups
                  .filter((group) => !group.archived_at)
                  .map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
              </select>
              <select
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={consultStatusFilter}
                onChange={(event) => setConsultStatusFilter(event.target.value)}
              >
                <option value="all">Все статусы</option>
                <option value="booked">Забронирована</option>
                <option value="completed">Проведена</option>
                <option value="cancelled">Отменена</option>
                <option value="no_show">Неявка</option>
              </select>
              <Input
                aria-label="Дата с"
                type="date"
                className="w-auto"
                value={consultDateFrom}
                onChange={(event) => setConsultDateFrom(event.target.value)}
              />
              <Input
                aria-label="Дата по"
                type="date"
                className="w-auto"
                value={consultDateTo}
                onChange={(event) => setConsultDateTo(event.target.value)}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    {[
                      "Студент",
                      "Поток",
                      "Дата / время",
                      "Тема",
                      "Длительность",
                      "Статус",
                      "Ссылка",
                      "Действия",
                    ].map((label) => (
                      <th key={label} className="px-4 py-3">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredBookings.map((booking) => {
                    const studentGroup = groups.find((group: any) =>
                      group.group_students?.some(
                        (row: any) => row.student_id === booking.student_id,
                      ),
                    );
                    return (
                      <ConsultationRow
                        key={booking.id}
                        booking={booking}
                        accessToken={session?.access_token ?? ""}
                        slots={freeSlots}
                        onSaved={() => void load()}
                        groupName={studentGroup?.name ?? "Без потока"}
                      />
                    );
                  })}
                  {filteredBookings.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                        Записей пока нет.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {meetingDraft && (
        <MeetingEditor
          open
          draft={meetingDraft}
          groups={groups}
          students={students}
          saving={saving}
          onChange={setMeetingDraft}
          onClose={() => setMeetingDraft(null)}
          onSave={() => void saveMeeting()}
        />
      )}
      <SlotCreator
        open={slotsOpen}
        accessToken={session?.access_token ?? ""}
        settings={workspace?.settings}
        initialDate={slotDraft ? slotDate(slotDraft) : calendarDate}
        initialTime={slotDraft ? displayTime(slotDraft.starts_at) : undefined}
        onClose={() => {
          setSlotsOpen(false);
          setSlotDraft(null);
        }}
        onCreated={() => void load()}
      />
      {eventDetail && (
        <EventDetails
          event={eventDetail}
          accessToken={session?.access_token ?? ""}
          onClose={() => setEventDetail(null)}
          onUpdated={() => void load()}
        />
      )}
      {bookingOpen && (
        <ManualBooking
          open
          accessToken={session?.access_token ?? ""}
          students={students}
          slots={freeSlots}
          value={bookingDraft}
          onChange={setBookingDraft}
          onClose={() => setBookingOpen(false)}
          onSaved={async () => {
            setBookingOpen(false);
            await load();
          }}
        />
      )}
    </div>
  );
}

function CalendarPanel({
  meetings,
  slots,
  consultations,
  bookedIds,
  mode,
  date,
  onDate,
  onMode,
  onClickCell,
  onEvent,
  compact = false,
}: {
  meetings: Meeting[];
  slots: Slot[];
  consultations: Booking[];
  bookedIds: Set<string>;
  mode: CalendarMode;
  date: string;
  onDate: (date: string) => void;
  onMode: (mode: CalendarMode) => void;
  onClickCell: (date: string, time: string) => void;
  onEvent: (event: any) => void;
  compact?: boolean;
}) {
  const [eventFilter, setEventFilter] = useState({
    groups: true,
    consultations: true,
    slots: true,
  });
  const days = useMemo(() => {
    if (mode === "day") return [date];
    const base = mode === "week" ? startOfWeek(date) : `${date.slice(0, 7)}-01`;
    if (mode === "month") {
      const firstOffset = (weekdayFor(base) + 6) % 7;
      return Array.from({ length: 42 }, (_, index) => addCalendarDays(base, index - firstOffset));
    }
    return Array.from({ length: 7 }, (_, index) => addCalendarDays(base, index));
  }, [date, mode]);
  const weekLabel =
    mode === "month"
      ? new Intl.DateTimeFormat("ru-RU", {
          month: "long",
          year: "numeric",
          timeZone: "Europe/Moscow",
        }).format(new Date(`${date.slice(0, 7)}-15T12:00:00Z`))
      : `${formatDay(days[0], { day: "numeric", month: "short" })} — ${formatDay(days[days.length - 1], { day: "numeric", month: "long", year: "numeric" })}`;
  function move(delta: number) {
    onDate(
      addCalendarDays(date, mode === "day" ? delta : mode === "week" ? delta * 7 : delta * 30),
    );
  }
  const eventsForDay = (day: string) =>
    [
      ...slots
        .filter((slot) => slotDate(slot) === day)
        .map((slot) => {
          const booking = consultations.find(
            (item) => item.slot_id === slot.id && item.status === "booked",
          );
          return {
            category: booking ? "consultations" : "slots",
            kind: booking ? "booked" : slot.is_closed ? "closed" : "free",
            id: booking?.id ?? slot.id,
            starts: slot.starts_at,
            ends: slot.ends_at,
            title: booking
              ? (booking.student?.full_name ?? "Консультация")
              : slot.is_closed
                ? "Закрытый слот"
                : "Свободно",
            raw: booking ?? slot,
          };
        }),
      ...meetings
        .filter(
          (meeting) =>
            meeting.starts_at && slotDate({ starts_at: meeting.starts_at } as Slot) === day,
        )
        .map((meeting) => ({
          category: "groups",
          kind: meeting.status === "cancelled" ? "cancelled" : "group",
          id: meeting.id,
          starts: meeting.starts_at!,
          ends: new Date(
            Date.parse(meeting.starts_at!) + (meeting.duration_minutes ?? 60) * 60000,
          ).toISOString(),
          title: meeting.title,
          raw: meeting,
        })),
      ...consultations
        .filter(
          (booking) =>
            booking.status !== "booked" &&
            toMoscowDatetimeLocal(booking.consultation_slots.starts_at).slice(0, 10) === day,
        )
        .map((booking) => ({
          category: "consultations",
          kind:
            booking.status === "completed"
              ? "completed"
              : booking.status === "cancelled"
                ? "cancelled"
                : "closed",
          id: booking.id,
          starts: booking.consultation_slots.starts_at,
          ends: booking.consultation_slots.ends_at,
          title: booking.student?.full_name ?? booking.status,
          raw: booking,
        })),
    ].filter((event) => eventFilter[event.category as keyof typeof eventFilter]);
  const activeDays = mode === "month" ? days : days;
  const calendarHours = Array.from({ length: 15 }, (_, index) => index + 9);

  return (
    <section
      className={`overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)] ${compact ? "" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3 sm:p-4">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Предыдущий период"
            onClick={() => move(-1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-40 text-center font-bold capitalize">{weekLabel}</div>
          <Button
            variant="outline"
            size="icon"
            aria-label="Следующий период"
            onClick={() => move(1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => onDate(moscowDateKey())}>
            Сегодня
          </Button>
        </div>
        {!compact && (
          <div className="flex rounded-xl bg-muted p-1">
            {(
              [
                ["day", "День"],
                ["week", "Неделя"],
                ["month", "Месяц"],
              ] as [CalendarMode, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => onMode(key)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${mode === key ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {!compact && (
        <div className="flex flex-wrap gap-2 border-b border-border px-3 py-2 sm:px-4">
          {(
            [
              ["groups", "Групповые встречи"],
              ["consultations", "Консультации"],
              ["slots", "Свободные слоты"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-1.5 rounded-full bg-muted/50 px-2.5 py-1 text-xs"
            >
              <input
                type="checkbox"
                checked={eventFilter[key]}
                onChange={(event) =>
                  setEventFilter((current) => ({ ...current, [key]: event.target.checked }))
                }
                className="accent-primary"
              />
              {label}
            </label>
          ))}
        </div>
      )}
      {mode === "month" ? (
        <div className="p-2 sm:p-4">
          <div className="grid grid-cols-7 border-l border-t border-border">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="border-b border-r border-border bg-muted/40 py-2 text-center text-xs font-semibold text-muted-foreground"
              >
                {day}
              </div>
            ))}
            {activeDays.map((day) => {
              const dayEvents = eventsForDay(day);
              const inMonth = day.slice(0, 7) === date.slice(0, 7);
              return (
                <button
                  key={day}
                  onClick={() => {
                    onDate(day);
                    onMode("day");
                  }}
                  className={`min-h-20 border-b border-r border-border p-1.5 text-left sm:min-h-24 sm:p-2 ${inMonth ? "bg-card" : "bg-muted/20 text-muted-foreground"}`}
                >
                  <div
                    className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs ${day === moscowDateKey() ? "bg-primary text-primary-foreground" : ""}`}
                  >
                    {Number(day.slice(-2))}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {dayEvents.slice(0, 4).map((event) => (
                      <span
                        key={event.id}
                        title={event.title}
                        className={`h-1.5 w-4 rounded-full ${event.kind === "group" ? "bg-sky-500" : event.kind === "booked" ? "bg-violet-500" : event.kind === "closed" ? "bg-slate-400" : event.kind === "cancelled" ? "bg-rose-500" : "bg-emerald-500"}`}
                      />
                    ))}
                  </div>
                  {dayEvents.length > 4 && (
                    <span className="text-[10px] text-muted-foreground">
                      +{dayEvents.length - 4}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-auto p-2 sm:p-4">
          <div className="mb-3 space-y-2 md:hidden">
            {activeDays
              .flatMap((day) => eventsForDay(day).map((event) => ({ ...event, day })))
              .sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts))
              .map((event) => (
                <button
                  key={`${event.day}-${event.id}`}
                  onClick={() => onEvent(event)}
                  className={`w-full rounded-xl border p-3 text-left ${eventTone(event.kind)}`}
                >
                  <span className="font-semibold">{event.title}</span>
                  <span className="mt-1 block text-sm capitalize">
                    {formatDay(event.day, { weekday: "short", day: "numeric", month: "short" })} ·{" "}
                    {displayTime(event.starts)}–{displayTime(event.ends)} МСК
                  </span>
                </button>
              ))}
            {activeDays.every((day) => eventsForDay(day).length === 0) && (
              <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
                На выбранный период событий нет. Нажмите на календарную ячейку, чтобы создать слот.
              </p>
            )}
          </div>
          <div
            className="hidden min-w-[740px] border-l border-t border-border md:grid"
            style={{
              gridTemplateColumns: `64px repeat(${activeDays.length}, minmax(88px, 1fr))`,
              gridTemplateRows: `40px repeat(${calendarHours.length}, ${compact ? 46 : 58}px) 24px`,
            }}
          >
            <div
              className="border-b border-r border-border bg-muted/30"
              style={{ gridColumn: 1, gridRow: 1 }}
            />
            {activeDays.map((day, index) => (
              <div
                key={`head-${day}`}
                className="border-b border-r border-border bg-muted/30 p-1 text-center"
                style={{ gridColumn: index + 2, gridRow: 1 }}
              >
                <div className="text-xs font-semibold">{RUSSIAN_DAYS[weekdayFor(day)]}</div>
                <div className="text-[11px] text-muted-foreground">
                  {formatDay(day, { day: "numeric", month: "short" })}
                </div>
              </div>
            ))}
            {calendarHours.map((hour, row) => (
              <Fragment key={`time-${hour}`}>
                <div
                  className="border-b border-r border-border pl-2 pt-1 text-left text-xs text-muted-foreground"
                  style={{ gridColumn: 1, gridRow: row + 2 }}
                >
                  {String(hour).padStart(2, "0")}:00
                </div>
                {activeDays.map((day, dayIndex) => (
                  <button
                    key={`${day}-${hour}`}
                    aria-label={`Открыть слот ${day} ${String(hour).padStart(2, "0")}:00 МСК`}
                    onClick={() => onClickCell(day, `${String(hour).padStart(2, "0")}:00`)}
                    className="border-b border-r border-border bg-background/30 hover:bg-primary/[0.04]"
                    style={{ gridColumn: dayIndex + 2, gridRow: row + 2 }}
                  />
                ))}
              </Fragment>
            ))}
            <div
              className="border-r border-border pl-2 pt-1 text-left text-[10px] font-medium text-muted-foreground"
              style={{ gridColumn: 1, gridRow: calendarHours.length + 2 }}
            >
              00:00
            </div>
            {activeDays.map((day, dayIndex) => (
              <div
                key={`${day}-midnight`}
                className="border-r border-border"
                style={{ gridColumn: dayIndex + 2, gridRow: calendarHours.length + 2 }}
              />
            ))}
            {activeDays.flatMap((day, dayIndex) =>
              eventsForDay(day).map((event) => {
                const start = new Date(event.starts).toISOString();
                const local = toMoscowDatetimeLocal(start);
                const hour = Number(local.slice(11, 13));
                const minute = Number(local.slice(14, 16));
                if (hour < 9 || hour > 23) return null;
                const endMinute = (Date.parse(event.ends) - Date.parse(event.starts)) / 60000;
                const rowStart = hour - 9 + 2;
                const span = Math.max(
                  1,
                  Math.min(calendarHours.length - (rowStart - 2), Math.ceil(endMinute / 60)),
                );
                return (
                  <button
                    key={`${day}-${event.id}`}
                    onClick={() => onEvent(event)}
                    style={{
                      gridColumn: dayIndex + 2,
                      gridRow: `${rowStart} / span ${span}`,
                      margin: 2,
                      zIndex: 5,
                    }}
                    className={`overflow-hidden rounded-md border px-1.5 py-1 text-left text-[10px] leading-tight shadow-sm sm:text-xs ${eventTone(event.kind)}`}
                  >
                    <span className="font-bold">
                      {displayTime(event.starts)}–{displayTime(event.ends)}
                    </span>
                    <span className="block truncate font-semibold">{event.title}</span>
                  </button>
                );
              }),
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
            <Legend color="bg-emerald-400" label="Свободно" />
            <Legend color="bg-violet-400" label="Консультация" />
            <Legend color="bg-sky-400" label="Групповая встреча" />
            <Legend color="bg-slate-400" label="Закрытый слот" />
            <Legend color="bg-rose-400" label="Отменено" />
          </div>
        </div>
      )}
    </section>
  );
}
function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i className={`h-2.5 w-2.5 rounded-sm ${color}`} />
      {label}
    </span>
  );
}

function MeetingEditor({
  open,
  draft,
  groups,
  students,
  saving,
  onChange,
  onClose,
  onSave,
}: {
  open: boolean;
  draft: Partial<Meeting>;
  groups: Group[];
  students: Student[];
  saving: boolean;
  onChange: (draft: Partial<Meeting>) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const [personQuery, setPersonQuery] = useState("");
  const groupIds: string[] = (draft as any).groupIds ?? [];
  const studentIds: string[] = (draft as any).studentIds ?? [];
  const update = (key: string, value: any) => onChange({ ...draft, [key]: value });
  const toggle = (key: "groupIds" | "studentIds", value: string) => {
    const current = key === "groupIds" ? groupIds : studentIds;
    update(
      key,
      current.includes(value) ? current.filter((id) => id !== value) : [...current, value],
    );
  };
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {draft.id ? "Изменить групповую встречу" : "Новая групповая встреча"}
          </DialogTitle>
          <DialogDescription>
            Укажите расписание и аудиторию. Встречи не расходуют лимит консультаций.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Название">
            <Input value={draft.title ?? ""} onChange={(e) => update("title", e.target.value)} />
          </Field>
          <Field label="Дата и время (МСК)">
            <Input
              type="datetime-local"
              value={toMoscowDatetimeLocal(draft.starts_at ?? null)}
              onChange={(e) => update("starts_at", fromMoscowDatetimeLocal(e.target.value))}
            />
          </Field>
          <Field label="Длительность, минут">
            <Input
              type="number"
              min="15"
              max="240"
              step="15"
              value={draft.duration_minutes ?? 60}
              onChange={(e) => update("duration_minutes", Number(e.target.value))}
            />
          </Field>
          <Field label="Ссылка на встречу">
            <Input
              placeholder="https://..."
              value={draft.meeting_url ?? ""}
              onChange={(e) => update("meeting_url", e.target.value)}
            />
          </Field>
          <Field label="Ссылка на запись">
            <Input
              placeholder="https://..."
              value={draft.recording_url ?? ""}
              onChange={(e) => update("recording_url", e.target.value)}
            />
          </Field>
          <Field label="Описание">
            <Textarea
              rows={2}
              value={draft.description ?? ""}
              onChange={(e) => update("description", e.target.value)}
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 rounded-xl bg-primary-soft/50 p-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={Boolean(draft.is_published)}
            onChange={(e) => update("is_published", e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          Видна студентам
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <fieldset className="rounded-xl border border-border p-3">
            <legend className="px-1 text-sm font-semibold">Потоки</legend>
            <div className="max-h-40 space-y-2 overflow-auto">
              {groups
                .filter((group: any) => !group.archived_at)
                .map((group: any) => (
                  <label key={group.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={groupIds.includes(group.id)}
                      onChange={() => toggle("groupIds", group.id)}
                      className="accent-primary"
                    />
                    {group.name}
                    <span className="text-xs text-muted-foreground">
                      ({group.group_students?.length ?? 0})
                    </span>
                  </label>
                ))}
            </div>
          </fieldset>
          <fieldset className="rounded-xl border border-border p-3">
            <legend className="px-1 text-sm font-semibold">Отдельные студенты</legend>
            <Input
              className="mb-2"
              placeholder="Поиск студента"
              value={personQuery}
              onChange={(e) => setPersonQuery(e.target.value)}
            />
            <div className="max-h-36 space-y-2 overflow-auto">
              {students
                .filter((student) =>
                  `${student.full_name ?? ""} ${student.login}`
                    .toLowerCase()
                    .includes(personQuery.toLowerCase()),
                )
                .map((student) => (
                  <label key={student.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={studentIds.includes(student.id)}
                      onChange={() => toggle("studentIds", student.id)}
                      className="accent-primary"
                    />
                    <span className="truncate">
                      {student.full_name ?? student.login}{" "}
                      <span className="text-xs text-muted-foreground">{student.login}</span>
                    </span>
                  </label>
                ))}
            </div>
          </fieldset>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="hero" onClick={onSave} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Сохранить
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SlotCreator({
  open,
  accessToken,
  settings,
  initialDate,
  initialTime,
  onClose,
  onCreated,
}: {
  open: boolean;
  accessToken: string;
  settings?: Workspace["settings"];
  initialDate: string;
  initialTime?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [startDate, setStartDate] = useState(initialDate);
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState(initialTime ?? "17:00");
  const [endTime, setEndTime] = useState("21:00");
  const [duration, setDuration] = useState(settings?.duration_minutes ?? 60);
  const [breakMinutes, setBreakMinutes] = useState(0);
  const [repeat, setRepeat] = useState(false);
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setStartDate(initialDate);
      setEndDate("");
      setStartTime(initialTime ?? "17:00");
      setEndTime("21:00");
      setDuration(settings?.duration_minutes ?? 60);
    }
  }, [open, initialDate, initialTime, settings?.duration_minutes]);
  let preview: ReturnType<typeof buildConsultationSlotPreview> = [];
  let previewError = "";
  try {
    if (startDate && startTime && endTime)
      preview = buildConsultationSlotPreview(
        {
          startDate,
          endDate: repeat ? endDate : undefined,
          startTime,
          endTime,
          durationMinutes: duration,
          breakMinutes,
          repeatDays,
        },
        Date.now(),
      );
  } catch (error) {
    previewError = error instanceof Error ? error.message : "Проверьте параметры расписания";
  }
  const updateRepeatDay = (weekday: number) =>
    setRepeatDays((days) =>
      days.includes(weekday) ? days.filter((day) => day !== weekday) : [...days, weekday],
    );
  async function create() {
    setSaving(true);
    try {
      const result = await createAdminConsultationSlots({ data: { accessToken, slots: preview } });
      toast.success(`Открыто слотов: ${result.count}`);
      onClose();
      onCreated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось открыть слоты");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Открыть свободные слоты</DialogTitle>
          <DialogDescription>
            Укажите интервал. Слоты будут созданы с часовым поясом МСК.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Дата">
            <Input
              type="date"
              min={moscowDateKey()}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
          <Field label="Время начала">
            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
          <Field label="Время окончания">
            <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </Field>
          <Field label="Длительность консультации">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            >
              {[30, 45, 60, 75, 90, 120].map((min) => (
                <option key={min} value={min}>
                  {min} минут
                </option>
              ))}
            </select>
          </Field>
          <Field label="Перерыв между слотами">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3"
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(Number(e.target.value))}
            >
              {[0, 5, 10, 15, 30].map((min) => (
                <option key={min} value={min}>
                  {min} минут
                </option>
              ))}
            </select>
          </Field>
        </div>
        <label className="flex items-center gap-2 rounded-xl bg-primary-soft/40 p-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={repeat}
            onChange={(e) => setRepeat(e.target.checked)}
            className="accent-primary"
          />
          Повторять по дням недели
        </label>
        {repeat && (
          <div className="space-y-3 rounded-xl border border-border p-3">
            <Field label="Дата окончания">
              <Input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((label, index) => {
                const value = (index + 1) % 7;
                return (
                  <label
                    key={label}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-sm ${repeatDays.includes(value) ? "border-primary bg-primary-soft text-primary" : "border-border"}`}
                  >
                    <input
                      className="sr-only"
                      type="checkbox"
                      checked={repeatDays.includes(value)}
                      onChange={() => updateRepeatDay(value)}
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </div>
        )}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
          <div className="font-semibold">
            Предварительный список: {preview.length} {preview.length === 1 ? "слот" : "слотов"}
          </div>
          {previewError && <p className="mt-1 text-sm text-destructive">{previewError}</p>}
          <div className="mt-2 max-h-40 space-y-1 overflow-auto text-sm">
            {preview.slice(0, 40).map((slot) => (
              <div key={slot.startsAt} className="flex justify-between">
                <span>{formatMoscowDateTime(slot.startsAt)}</span>
                <span>
                  {displayTime(slot.startsAt)}–{displayTime(slot.endsAt)} МСК
                </span>
              </div>
            ))}
            {preview.length > 40 && (
              <div className="text-muted-foreground">Ещё {preview.length - 40} слотов</div>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button
            variant="hero"
            onClick={() => void create()}
            disabled={!preview.length || Boolean(previewError) || (repeat && !endDate) || saving}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Открыть {preview.length} слотов
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ConsultationRow({
  booking,
  accessToken,
  slots,
  groupName,
  onSaved,
}: {
  booking: Booking;
  accessToken: string;
  slots: Slot[];
  groupName: string;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState(booking.status);
  const [slotId, setSlotId] = useState(booking.slot_id);
  const [url, setUrl] = useState(booking.meeting_url ?? "");
  const [charge, setCharge] = useState(Boolean(booking.credit_deducted));
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try {
      await updateAdminConsultation({
        data: {
          accessToken,
          consultationId: booking.id,
          status,
          slotId: status === "booked" ? slotId : null,
          meetingUrl: url,
          chargeNoShow: charge,
        },
      });
      toast.success("Консультация обновлена");
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось обновить запись");
    } finally {
      setSaving(false);
    }
  }
  const statusLabel: Record<string, string> = {
    booked: "Забронирована",
    completed: "Проведена",
    cancelled: "Отменена",
    no_show: "Неявка",
  };
  return (
    <tr className="align-top">
      <td className="px-4 py-3">
        <div className="font-semibold">{booking.student?.full_name ?? "Студент"}</div>
        <div className="text-xs text-muted-foreground">{booking.student?.login}</div>
      </td>
      <td className="px-4 py-3">{groupName}</td>
      <td className="px-4 py-3">{formatMoscowDateTime(booking.consultation_slots.starts_at)}</td>
      <td className="max-w-48 px-4 py-3">{booking.topic || "Без темы"}</td>
      <td className="px-4 py-3">
        {Math.round(
          (Date.parse(booking.consultation_slots.ends_at) -
            Date.parse(booking.consultation_slots.starts_at)) /
            60000,
        )}{" "}
        мин
      </td>
      <td className="px-4 py-3">
        <select
          className="h-9 rounded-md border border-input bg-background px-2"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {Object.entries(statusLabel).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {status === "no_show" && (
          <label className="mt-1 flex items-center gap-1 text-xs">
            <input type="checkbox" checked={charge} onChange={(e) => setCharge(e.target.checked)} />
            Списать консультацию
          </label>
        )}
      </td>
      <td className="px-4 py-3">
        <Input
          className="min-w-44"
          placeholder="https://ссылка"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </td>
      <td className="px-4 py-3">
        <div className="flex gap-1">
          <select
            className="h-9 max-w-32 rounded-md border border-input bg-background px-1 text-xs"
            value={slotId}
            onChange={(e) => {
              setSlotId(e.target.value);
              setStatus("booked");
            }}
          >
            <option value={booking.slot_id}>Текущее время</option>
            {slots
              .filter((slot) => slot.id !== booking.slot_id)
              .map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {formatMoscowDateTime(slot.starts_at)}
                </option>
              ))}
          </select>
          <Button variant="hero" size="sm" onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          </Button>
        </div>
      </td>
    </tr>
  );
}

function SettingsEditor({
  accessToken,
  settings,
}: {
  accessToken: string;
  settings: Workspace["settings"];
}) {
  const [open, setOpen] = useState(false);
  const [credits, setCredits] = useState(settings.consultations_per_course);
  const [duration, setDuration] = useState(settings.duration_minutes);
  const [notice, setNotice] = useState(settings.cancellation_notice_hours);
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try {
      await updateAdminConsultationSettings({
        data: {
          accessToken,
          consultationsPerCourse: credits,
          durationMinutes: duration,
          cancellationNoticeHours: notice,
        },
      });
      toast.success("Правила консультаций сохранены");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить настройки");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Settings2 className="h-4 w-4" /> Настроить
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Правила консультаций</DialogTitle>
            <DialogDescription>
              Эти значения используются сервером при бронировании.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Консультаций на полный курс">
              <Input
                type="number"
                min="0"
                max="20"
                value={credits}
                onChange={(e) => setCredits(Number(e.target.value))}
              />
            </Field>
            <Field label="Длительность, минут">
              <Input
                type="number"
                min="15"
                max="240"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
              />
            </Field>
            <Field label="Минимум часов до отмены или переноса">
              <Input
                type="number"
                min="0"
                max="720"
                value={notice}
                onChange={(e) => setNotice(Number(e.target.value))}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Отмена
            </Button>
            <Button variant="hero" onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Сохранить
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ManualBooking({
  open,
  accessToken,
  students,
  slots,
  value,
  onChange,
  onClose,
  onSaved,
}: {
  open: boolean;
  accessToken: string;
  students: Student[];
  slots: Slot[];
  value: { studentId: string; slotId: string; topic: string };
  onChange: (value: { studentId: string; slotId: string; topic: string }) => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  async function submit() {
    setSaving(true);
    try {
      await adminBookConsultation({
        data: { accessToken, studentId: value.studentId, slotId: value.slotId, topic: value.topic },
      });
      toast.success("Консультация назначена");
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось назначить консультацию");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Назначить консультацию</DialogTitle>
          <DialogDescription>
            Ручная запись проверяет оплату и лимит так же, как бронирование студентом.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Студент">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3"
              value={value.studentId}
              onChange={(e) => onChange({ ...value, studentId: e.target.value })}
            >
              <option value="">Выберите студента</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.full_name ?? student.login} · {student.login}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Свободное время">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3"
              value={value.slotId}
              onChange={(e) => onChange({ ...value, slotId: e.target.value })}
            >
              <option value="">Выберите слот</option>
              {slots.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {formatMoscowDateTime(slot.starts_at)} — {displayTime(slot.ends_at)} МСК
                </option>
              ))}
            </select>
          </Field>
          <Field label="Тема">
            <Input
              value={value.topic}
              maxLength={500}
              onChange={(e) => onChange({ ...value, topic: e.target.value })}
            />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button
            variant="hero"
            disabled={saving || !value.studentId || !value.slotId}
            onClick={() => void submit()}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CalendarDays className="h-4 w-4" />
            )}
            Назначить
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EventDetails({
  event,
  accessToken,
  onClose,
  onUpdated,
}: {
  event: any;
  accessToken: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const isEditableSlot = event.kind === "free" || event.kind === "closed";
  const [startsAt, setStartsAt] = useState(toMoscowDatetimeLocal(event.starts));
  const [endsAt, setEndsAt] = useState(toMoscowDatetimeLocal(event.ends));
  const [closed, setClosed] = useState(event.kind === "closed");
  const [saving, setSaving] = useState(false);
  async function saveSlot() {
    setSaving(true);
    try {
      await setAdminConsultationSlot({
        data: {
          accessToken,
          id: event.raw.id,
          startsAt: fromMoscowDatetimeLocal(startsAt) ?? "",
          endsAt: fromMoscowDatetimeLocal(endsAt) ?? "",
          isClosed: closed,
        },
      });
      toast.success(closed ? "Слот закрыт" : "Слот сохранён");
      onClose();
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить слот");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{event.title}</DialogTitle>
          <DialogDescription>Событие календаря · МСК</DialogDescription>
        </DialogHeader>
        <div className={`rounded-xl border p-4 ${eventTone(event.kind)}`}>
          <div className="font-semibold">
            {formatMoscowDateTime(event.starts)} — {displayTime(event.ends)}
          </div>
          <div className="mt-1 text-sm">
            {event.kind === "free"
              ? "Свободный слот"
              : event.kind === "group"
                ? "Групповая встреча"
                : event.kind === "booked"
                  ? "Индивидуальная консультация"
                  : event.kind === "cancelled"
                    ? "Отменено"
                    : event.kind === "completed"
                      ? "Консультация проведена"
                      : "Закрытый слот"}
          </div>
        </div>
        {isEditableSlot && (
          <div className="space-y-3">
            <Field label="Начало (МСК)">
              <Input
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </Field>
            <Field label="Окончание (МСК)">
              <Input
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={closed}
                onChange={(e) => setClosed(e.target.checked)}
                className="accent-primary"
              />
              Закрыть слот для бронирования
            </label>
            <Button variant="hero" onClick={() => void saveSlot()} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Сохранить слот
            </Button>
          </div>
        )}
        {event.raw?.meeting_url && (
          <Button asChild variant="outline">
            <a href={event.raw.meeting_url} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" />
              Открыть встречу
            </a>
          </Button>
        )}
        <Button variant="outline" onClick={onClose}>
          Закрыть
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <Label>{label}</Label>
      {children}
    </label>
  );
}
