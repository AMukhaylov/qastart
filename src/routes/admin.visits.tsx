import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Globe2, Loader2, MousePointerClick, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import { getAdminSiteActivity } from "@/server/site-activity.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/visits")({ component: AdminSiteVisits });

type SiteActivity = Awaited<ReturnType<typeof getAdminSiteActivity>>;
type EventRow = SiteActivity["events"][number];
type PeriodDays = 7 | 30 | 90;
const EMPTY_EVENTS: EventRow[] = [];

const TIME_ZONE = "Asia/Yekaterinburg";

function localDayKey(value: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE }).format(new Date(value));
}

function formatTime(value: string) {
  return new Date(value).toLocaleString("ru-RU", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDay(value: string) {
  return new Date(`${value}T12:00:00+05:00`).toLocaleDateString("ru-RU", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
  });
}

function Metric({
  title,
  value,
  note,
  icon: Icon,
}: {
  title: string;
  value: number;
  note: string;
  icon: typeof Users;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="mt-2 text-3xl font-extrabold tabular-nums">
            {value.toLocaleString("ru-RU")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{note}</p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </section>
  );
}

function AdminSiteVisits() {
  const { session, isAdmin, rolesLoading } = useAuth();
  const [period, setPeriod] = useState<PeriodDays>(30);
  const [search, setSearch] = useState("");
  const [data, setData] = useState<SiteActivity | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (showError = false) => {
      const accessToken = session?.access_token;
      if (!accessToken || !isAdmin) return;
      setLoading(true);
      try {
        setData(await getAdminSiteActivity({ data: { accessToken, days: period } }));
      } catch {
        if (showError) toast.error("Не удалось загрузить аналитику посещений");
      } finally {
        setLoading(false);
      }
    },
    [isAdmin, period, session?.access_token],
  );

  useEffect(() => {
    if (rolesLoading) return;
    void load();
  }, [load, rolesLoading]);

  useAutoRefresh(() => load(), { enabled: isAdmin && !rolesLoading });

  const events = data?.events ?? EMPTY_EVENTS;
  const stats = useMemo(() => {
    const ipAddresses = new Set(
      events.flatMap((event) => (event.ipAddress ? [event.ipAddress] : [])),
    );
    const visitors = new Set(events.map((event) => event.visitorId));
    const pageViews = events.filter((event) => event.eventType === "page_view");
    const clicks = events.filter((event) => event.eventType === "click");
    const pages = new Map<string, number>();
    const actions = new Map<string, number>();
    for (const event of pageViews) pages.set(event.pagePath, (pages.get(event.pagePath) ?? 0) + 1);
    for (const event of clicks) {
      const label = event.actionLabel || event.targetPath || "Кнопка без подписи";
      actions.set(label, (actions.get(label) ?? 0) + 1);
    }
    const daily: { date: string; views: number; ips: Set<string> }[] = [];
    const byDate = new Map<string, { views: number; ips: Set<string> }>();
    for (const event of pageViews) {
      const date = localDayKey(event.occurredAt);
      const bucket = byDate.get(date) ?? { views: 0, ips: new Set<string>() };
      bucket.views += 1;
      if (event.ipAddress) bucket.ips.add(event.ipAddress);
      byDate.set(date, bucket);
    }
    for (let offset = period - 1; offset >= 0; offset -= 1) {
      const date = new Date(Date.now() - offset * 24 * 60 * 60 * 1000).toLocaleDateString("sv-SE", {
        timeZone: TIME_ZONE,
      });
      const bucket = byDate.get(date) ?? { views: 0, ips: new Set<string>() };
      daily.push({ date, views: bucket.views, ips: bucket.ips });
    }
    return {
      uniqueIps: ipAddresses.size,
      visitors: visitors.size,
      pageViews: pageViews.length,
      clicks: clicks.length,
      pages: [...pages].sort((a, b) => b[1] - a[1]).slice(0, 6),
      actions: [...actions].sort((a, b) => b[1] - a[1]).slice(0, 6),
      daily,
      maxViews: Math.max(1, ...daily.map((day) => day.views)),
    };
  }, [events, period]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("ru-RU");
    if (!query) return events.slice(0, 200);
    return events
      .filter((event) =>
        [
          event.ipAddress,
          event.pagePath,
          event.actionLabel,
          event.targetPath,
          event.user?.fullName,
          event.user?.login,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("ru-RU")
          .includes(query),
      )
      .slice(0, 200);
  }, [events, search]);

  return (
    <main className="min-h-full bg-gradient-to-br from-primary-soft/50 via-background to-background px-4 py-6 md:px-8 md:py-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">АДМИНИСТРИРОВАНИЕ</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight md:text-3xl">
              Посещения сайта
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              IP-адреса посетителей, просмотренные страницы и нажатия.
            </p>
            {data && (
              <p className="mt-1 text-xs text-muted-foreground">
                Обновлено {formatTime(data.generatedAt)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Период аналитики посещений"
              className="h-10 rounded-xl border border-input bg-background px-3 text-sm shadow-sm"
              value={period}
              onChange={(event) => setPeriod(Number(event.target.value) as PeriodDays)}
            >
              <option value={7}>7 дней</option>
              <option value={30}>30 дней</option>
              <option value={90}>90 дней</option>
            </select>
            <Button variant="outline" onClick={() => void load(true)} disabled={loading}>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Обновить
            </Button>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            title="Уникальные IP"
            value={stats.uniqueIps}
            note={`за ${period} дней`}
            icon={Globe2}
          />
          <Metric title="Посетители" value={stats.visitors} note="сессии браузера" icon={Users} />
          <Metric
            title="Просмотры страниц"
            value={stats.pageViews}
            note={`за ${period} дней`}
            icon={Eye}
          />
          <Metric
            title="Нажатия"
            value={stats.clicks}
            note="на кнопки и ссылки"
            icon={MousePointerClick}
          />
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <h2 className="font-bold">Посещения по дням</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Столбцы показывают просмотры, точки — уникальные IP.
            </p>
            <div className="mt-5 flex h-48 items-end gap-1 overflow-x-auto border-b border-border pb-2">
              {stats.daily.map((day) => (
                <div
                  key={day.date}
                  className="flex h-full min-w-5 flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {day.views || ""}
                  </span>
                  <div
                    className="w-full min-w-2 rounded-t-md bg-primary/80"
                    style={{ height: `${Math.max(3, (day.views / stats.maxViews) * 100)}%` }}
                    title={`${formatDay(day.date)}: ${day.views} просмотров, ${day.ips.size} IP`}
                  />
                  {(period <= 7 || new Date(`${day.date}T12:00:00+05:00`).getDate() === 1) && (
                    <span className="mt-1 whitespace-nowrap text-[10px] text-muted-foreground">
                      {formatDay(day.date)}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Активность администраторов исключена.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-1">
            <RankList title="Популярные страницы" rows={stats.pages} empty="Просмотров пока нет" />
            <RankList title="Частые нажатия" rows={stats.actions} empty="Нажатий пока нет" />
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 md:p-5">
            <div>
              <h2 className="font-bold">Последние действия</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Хранятся 90 дней; значения полей и содержимое форм не записываются.
              </p>
            </div>
            <div className="w-full max-w-sm">
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Поиск по IP, странице или действию"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Время</th>
                  <th className="px-4 py-3">IP</th>
                  <th className="px-4 py-3">Посетитель</th>
                  <th className="px-4 py-3">Действие</th>
                  <th className="px-4 py-3">Страница</th>
                  <th className="px-4 py-3">Переход</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredEvents.map((event) => (
                  <ActivityRow key={event.id} event={event} />
                ))}
                {!filteredEvents.length && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                      {loading ? "Загружаем данные…" : "За выбранный период действий пока нет."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
            Показано {filteredEvents.length} из {events.length} событий.
          </p>
        </section>
      </div>
    </main>
  );
}

function RankList({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: [string, number][];
  empty: string;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <h2 className="font-bold">{title}</h2>
      <div className="mt-3 space-y-3">
        {rows.length ? (
          rows.map(([label, count]) => (
            <div key={label} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate" title={label}>
                {label}
              </span>
              <span className="rounded-full bg-primary-soft px-2.5 py-1 font-semibold tabular-nums text-primary">
                {count}
              </span>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">{empty}</p>
        )}
      </div>
    </section>
  );
}

function ActivityRow({ event }: { event: EventRow }) {
  const visitor =
    event.user?.fullName || event.user?.login || `Гость · ${event.visitorId.slice(0, 8)}`;
  const action =
    event.eventType === "page_view" ? "Просмотр страницы" : event.actionLabel || "Нажатие";
  return (
    <tr className="align-top hover:bg-muted/30">
      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
        {formatTime(event.occurredAt)}
      </td>
      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
        {event.ipAddress ?? "не определён"}
      </td>
      <td className="px-4 py-3">{visitor}</td>
      <td className="max-w-[220px] px-4 py-3" title={action}>
        {action}
      </td>
      <td className="max-w-[220px] px-4 py-3 font-mono text-xs" title={event.pagePath}>
        {event.pagePath}
      </td>
      <td
        className="max-w-[260px] px-4 py-3 font-mono text-xs"
        title={event.targetPath ?? undefined}
      >
        {event.targetPath ?? "—"}
      </td>
    </tr>
  );
}
