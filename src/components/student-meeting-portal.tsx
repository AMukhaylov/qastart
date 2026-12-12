import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Loader2,
  RotateCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  bookStudentConsultation,
  cancelStudentConsultation,
  listStudentMeetingPortal,
  rescheduleStudentConsultation,
} from "@/server/meetings.functions";
import { formatMoscowDateTime } from "@/lib/moscow-time";

type Portal = Awaited<ReturnType<typeof listStudentMeetingPortal>>;
type Slot = Portal["slots"][number];
type Consultation = Portal["consultations"][number];

function moscowDay(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}
function dayLabel(day: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${day}T12:00:00Z`));
}
function addDay(day: string, delta: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}
function shiftMonth(month: string, delta: number) {
  const date = new Date(`${month}-15T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}
function monthLabel(month: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    month: "long",
    year: "numeric",
    timeZone: "Europe/Moscow",
  }).format(new Date(`${month}-15T12:00:00Z`));
}
function weekday(day: string) {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}
function timeLabel(value: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function StudentMeetingPortal({ accessToken }: { accessToken: string }) {
  const [data, setData] = useState<Portal | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState("");
  const [calendarMonth, setCalendarMonth] = useState(() =>
    moscowDay(new Date().toISOString()).slice(0, 7),
  );
  const [selectedSlot, setSelectedSlot] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const next = await listStudentMeetingPortal({ data: { accessToken } });
        setData(next);
        setSelectedDay((current) =>
          next.slots.some((slot) => moscowDay(slot.starts_at) === current)
            ? current
            : next.slots[0]
              ? moscowDay(next.slots[0].starts_at)
              : "",
        );
        setSelectedSlot((current) =>
          next.slots.some((slot) => slot.id === current) ? current : "",
        );
      } catch (error) {
        if (!quiet)
          toast.error(error instanceof Error ? error.message : "Не удалось загрузить встречи");
      } finally {
        setLoading(false);
      }
    },
    [accessToken],
  );

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 20_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const daySlots = useMemo(
    () => (data?.slots ?? []).filter((slot) => moscowDay(slot.starts_at) === selectedDay),
    [data?.slots, selectedDay],
  );
  const availableDays = useMemo(
    () => [...new Set((data?.slots ?? []).map((slot) => moscowDay(slot.starts_at)))],
    [data?.slots],
  );
  const monthDays = useMemo(() => {
    const first = `${calendarMonth}-01`;
    const mondayOffset = (weekday(first) + 6) % 7;
    return Array.from({ length: 42 }, (_, index) => addDay(first, index - mondayOffset));
  }, [calendarMonth]);
  useEffect(() => {
    if (selectedDay) setCalendarMonth(selectedDay.slice(0, 7));
  }, [selectedDay]);
  const upcoming = useMemo(
    () =>
      (data?.consultations ?? [])
        .filter(
          (booking) =>
            booking.status === "booked" &&
            Date.parse(booking.consultation_slots.starts_at) >= Date.now(),
        )
        .sort(
          (a, b) =>
            Date.parse(a.consultation_slots.starts_at) - Date.parse(b.consultation_slots.starts_at),
        ),
    [data?.consultations],
  );
  const history = (data?.consultations ?? []).filter(
    (booking) => !upcoming.some((item) => item.id === booking.id),
  );
  const upcomingGroupMeetings = (data?.meetings ?? []).filter(
    (meeting) => meeting.starts_at && Date.parse(meeting.starts_at) >= Date.now(),
  );

  async function book() {
    if (!selectedSlot) return;
    setBusy(true);
    try {
      await bookStudentConsultation({ data: { accessToken, slotId: selectedSlot, topic } });
      toast.success("Консультация забронирована");
      setTopic("");
      setSelectedSlot("");
      await refresh(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось забронировать время");
      await refresh(true);
    } finally {
      setBusy(false);
    }
  }
  async function cancel(booking: Consultation) {
    setBusy(true);
    try {
      await cancelStudentConsultation({ data: { accessToken, consultationId: booking.id } });
      toast.success("Запись отменена, консультация возвращена на баланс");
      await refresh(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отменить запись");
    } finally {
      setBusy(false);
    }
  }
  async function reschedule(booking: Consultation, slotId: string) {
    setBusy(true);
    try {
      await rescheduleStudentConsultation({
        data: { accessToken, consultationId: booking.id, newSlotId: slotId },
      });
      toast.success("Время консультации перенесено");
      await refresh(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось перенести запись");
      await refresh(true);
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data)
    return (
      <div className="mt-4 flex justify-center rounded-2xl bg-muted/40 p-8">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  if (!data)
    return (
      <p className="mt-4 rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">
        Не удалось загрузить расписание. Попробуйте обновить раздел.
      </p>
    );

  return (
    <div className="mt-5 space-y-4">
      <section className="rounded-2xl border border-primary/15 bg-background/70 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-bold">Индивидуальные консультации</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {data.hasAccess
                ? `Доступно ${data.remaining} из ${data.settings.consultations_per_course} · ${data.settings.duration_minutes} минут`
                : "Бронирование доступно после подтверждения оплаты полного курса."}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>
            <RotateCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Обновить
          </Button>
        </div>
        {data.hasAccess && data.remaining > 0 && (
          <div className="mt-4 space-y-3">
            {availableDays.length ? (
              <>
                <div className="rounded-xl border border-border p-3">
                  <div className="mb-3 flex items-center justify-between">
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label="Предыдущий месяц"
                      onClick={() => setCalendarMonth((month) => shiftMonth(month, -1))}
                    >
                      ‹
                    </Button>
                    <div className="font-semibold capitalize">{monthLabel(calendarMonth)}</div>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label="Следующий месяц"
                      onClick={() => setCalendarMonth((month) => shiftMonth(month, 1))}
                    >
                      ›
                    </Button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day) => (
                      <div key={day} className="py-1 text-xs font-semibold text-muted-foreground">
                        {day}
                      </div>
                    ))}
                    {monthDays.map((day) => {
                      const available = availableDays.includes(day);
                      const inMonth = day.slice(0, 7) === calendarMonth;
                      return (
                        <button
                          key={day}
                          type="button"
                          disabled={!available}
                          aria-label={`${dayLabel(day)}${available ? ", есть свободные слоты" : ", свободных слотов нет"}`}
                          onClick={() => {
                            setSelectedDay(day);
                            setSelectedSlot("");
                          }}
                          className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm ${selectedDay === day ? "bg-primary font-bold text-primary-foreground" : available ? "bg-emerald-50 font-semibold text-emerald-800 hover:ring-2 hover:ring-primary/30" : `text-muted-foreground/50 ${inMonth ? "" : "opacity-40"}`}`}
                        >
                          {Number(day.slice(-2))}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Цветом отмечены даты со свободным временем · МСК
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {daySlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setSelectedSlot(slot.id)}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold ${selectedSlot === slot.id ? "border-primary bg-primary text-primary-foreground" : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-400"}`}
                    >
                      {timeLabel(slot.starts_at)}–{timeLabel(slot.ends_at)} МСК
                    </button>
                  ))}
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <Input
                    maxLength={500}
                    placeholder="Тема консультации (необязательно)"
                    value={topic}
                    onChange={(event) => setTopic(event.target.value)}
                  />
                  <Button
                    variant="hero"
                    onClick={() => void book()}
                    disabled={!selectedSlot || busy}
                  >
                    <CalendarDays className="h-4 w-4" /> Забронировать
                  </Button>
                </div>
              </>
            ) : (
              <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
                Свободных дат пока нет. Здесь появятся слоты, когда наставник откроет расписание.
              </p>
            )}
          </div>
        )}
        {data.hasAccess && data.remaining === 0 && (
          <p className="mt-3 rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
            Все консультации курса использованы.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-primary/15 bg-background/70 p-4">
        <h3 className="font-bold">Предстоящие встречи</h3>
        <div className="mt-3 space-y-2">
          {upcoming.map((booking) => (
            <div
              key={booking.id}
              className="rounded-xl border border-violet-200 bg-violet-50/70 p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">Индивидуальная консультация</div>
                  <div className="mt-1 text-sm">
                    {formatMoscowDateTime(booking.consultation_slots.starts_at)} · МСК
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {booking.topic || "Тема не указана"} · {data.settings.duration_minutes} минут
                  </div>
                </div>
                <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-800">
                  Забронирована
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {booking.meeting_url && (
                  <Button asChild size="sm" variant="outline">
                    <a href={booking.meeting_url} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" /> Подключиться
                    </a>
                  </Button>
                )}
                {data.slots.length > 0 && (
                  <select
                    className="h-9 max-w-full rounded-md border border-input bg-background px-2 text-sm"
                    value=""
                    disabled={
                      busy ||
                      Date.now() >
                        Date.parse(booking.consultation_slots.starts_at) -
                          data.settings.cancellation_notice_hours * 3600000
                    }
                    onChange={(event) =>
                      event.target.value && void reschedule(booking, event.target.value)
                    }
                  >
                    <option value="">Перенести на другое время…</option>
                    {data.slots.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {formatMoscowDateTime(slot.starts_at)} · МСК
                      </option>
                    ))}
                  </select>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  disabled={
                    busy ||
                    Date.now() >
                      Date.parse(booking.consultation_slots.starts_at) -
                        data.settings.cancellation_notice_hours * 3600000
                  }
                  onClick={() => void cancel(booking)}
                >
                  <XCircle className="h-4 w-4" /> Отменить
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Отмена и перенос доступны не позднее чем за{" "}
                {data.settings.cancellation_notice_hours} ч.
              </p>
            </div>
          ))}
          {!upcoming.length && (
            <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
              Предстоящих встреч пока нет.
            </p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-primary/15 bg-background/70 p-4">
        <h3 className="font-bold">Групповые встречи</h3>
        <div className="mt-3 space-y-2">
          {upcomingGroupMeetings.length ? (
            upcomingGroupMeetings.map((meeting) => (
              <MeetingCard
                key={meeting.id}
                title={meeting.title}
                description={meeting.description}
                startsAt={meeting.starts_at!}
                url={meeting.meeting_url}
                type="Групповая встреча"
              />
            ))
          ) : (
            <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
              Предстоящих групповых встреч пока нет.
            </p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-primary/15 bg-background/70 p-4">
        <h3 className="font-bold">История консультаций</h3>
        <div className="mt-3 space-y-2">
          {history.length ? (
            history.map((booking) => {
              const status =
                booking.status === "completed"
                  ? (["Проведена", "text-emerald-700", CheckCircle2] as const)
                  : booking.status === "no_show"
                    ? (["Неявка", "text-rose-700", Clock3] as const)
                    : (["Отменена", "text-muted-foreground", XCircle] as const);
              const Icon = status[2];
              return (
                <div
                  key={booking.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 p-3"
                >
                  <div>
                    <div className="font-semibold">
                      {formatMoscowDateTime(booking.consultation_slots.starts_at)} · МСК
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {booking.topic || "Индивидуальная консультация"}
                    </div>
                  </div>
                  <span className={`flex items-center gap-1 text-sm font-semibold ${status[1]}`}>
                    <Icon className="h-4 w-4" />
                    {status[0]}
                  </span>
                </div>
              );
            })
          ) : (
            <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
              История появится после первой консультации.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function MeetingCard({
  title,
  description,
  startsAt,
  url,
  type,
}: {
  title: string;
  description: string;
  startsAt: string;
  url: string;
  type: string;
}) {
  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-800">
          {type}
        </span>
        <span className="flex items-center gap-1 text-sm">
          <Clock3 className="h-4 w-4" />
          {formatMoscowDateTime(startsAt)} · МСК
        </span>
      </div>
      <div className="mt-2 font-semibold">{title}</div>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      {url && (
        <Button asChild size="sm" variant="outline" className="mt-3">
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> Подключиться
          </a>
        </Button>
      )}
    </div>
  );
}
