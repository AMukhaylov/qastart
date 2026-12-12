import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  Banknote,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  Info,
  Loader2,
  MoreHorizontal,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShoppingCart,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import {
  commerceOrderAccess,
  commerceOrderAccessLabel,
  commerceOrderFormat,
  paymentStatusLabel,
} from "@/lib/admin-commerce";
import { salesReadiness } from "@/lib/course-commerce";
import {
  getAdminCommerceData,
  updateCommerceSettings,
  confirmCoursePayment,
  rejectCoursePayment,
} from "@/server/commerce.functions";
import { setAdminStudentFullPayment } from "@/server/students.functions";

export const Route = createFileRoute("/admin/commerce")({ component: AdminCommerce });

type Profile = { full_name: string | null; login: string | null };
type Order = {
  id: string;
  order_number: number;
  user_id: string;
  status: string;
  format: string;
  total_kopecks: number;
  price_kopecks: number;
  discount_kopecks: number;
  created_at: string;
  reported_at: string | null;
  paid_at: string | null;
  payment_details: string | null;
  admin_comment: string | null;
  bank_reference: string | null;
  reviewed_by: string | null;
  admin_recorded: boolean;
  access_revoked_at: string | null;
  access_revoked_by: string | null;
  student: Profile | null;
  reviewer: Profile | null;
  accessRevoker: Profile | null;
};
type CommerceSettings = {
  price_kopecks: number;
  trial_days: number[];
  payment_enabled: boolean;
  qr_path: string | null;
  sbp_url?: string | null;
  recipient: string;
  payment_instructions: string;
  approved_legal_version: string | null;
};
type Data = {
  settings: CommerceSettings;
  counts: { total: number; awaitingConfirmation: number; paid: number };
  lessonDays: number[];
  orders: Order[];
};
type Filters = { query: string; payment: string; access: string; from: string; to: string };
const emptyFilters: Filters = { query: "", payment: "all", access: "all", from: "", to: "" };

function rubles(kopecks: number) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(kopecks / 100);
}

function dateTime(value: string | null) {
  return value ? new Date(value).toLocaleString("ru-RU") : "Не указана";
}

function AdminCommerce() {
  const { session } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [activeTab, setActiveTab] = useState("orders");
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState("");
  const [freeLessonsDraft, setFreeLessonsDraft] = useState("");
  const [settingsDirty, setSettingsDirty] = useState(false);
  const settingsDirtyRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(
    async (quiet = false) => {
      if (!session?.access_token) return;
      if (settingsDirtyRef.current) {
        if (!quiet) toast.error("Сначала сохраните или отмените изменения настроек курса");
        return;
      }
      if (!quiet) {
        setLoading(true);
        setLoadError(false);
      }
      try {
        const next = (await getAdminCommerceData({
          data: { accessToken: session.access_token },
        })) as Data;
        if (settingsDirtyRef.current) return;
        setData(next);
        setPriceDraft(String(next.settings.price_kopecks / 100));
        setFreeLessonsDraft(String(next.settings.trial_days?.length ?? 1));
      } catch (error) {
        if (!quiet) {
          setLoadError(true);
          toast.error(error instanceof Error ? error.message : "Не удалось загрузить оплаты");
        }
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [session?.access_token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(() => load(true), {
    enabled: !loading && !savingSettings && !busyOrderId && !settingsDirty,
  });

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!settingsDirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const settings = data?.settings;
  const lessonDays = data?.lessonDays ?? [];
  const courseLessonCount = lessonDays.length;
  const maxFreeLessons = Math.min(courseLessonCount, 14);
  const ready = settings
    ? salesReadiness({
        paymentEnabled: settings.payment_enabled,
        qrPath: settings.qr_path,
        recipient: settings.recipient ?? "",
        instruction: settings.payment_instructions ?? "",
        approvedLegalVersion: settings.approved_legal_version,
      })
    : null;

  const filteredOrders = useMemo(() => {
    const rows = [...(data?.orders ?? [])];
    const query = filters.query.trim().toLocaleLowerCase("ru-RU");
    return rows
      .filter((order) => {
        if (query) {
          const studentName = order.student?.full_name ?? "";
          const login = order.student?.login ?? "";
          if (
            !`${studentName} ${login} ${order.order_number} ${order.id}`
              .toLocaleLowerCase("ru-RU")
              .includes(query)
          )
            return false;
        }
        if (filters.payment !== "all" && order.status !== filters.payment) return false;
        const access = commerceOrderAccess(order);
        if (filters.access !== "all" && access !== filters.access) return false;
        const created = order.created_at.slice(0, 10);
        if (filters.from && created < filters.from) return false;
        if (filters.to && created > filters.to) return false;
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [data?.orders, filters]);

  const selectedOrder = data?.orders.find((order) => order.id === selectedOrderId) ?? null;

  function isCurrentAccessOrder(order: Order) {
    const candidates = (data?.orders ?? [])
      .filter(
        (candidate) =>
          candidate.user_id === order.user_id &&
          (candidate.status === "paid" || candidate.admin_recorded),
      )
      .sort((a, b) => {
        const aActive = a.status === "paid" && !a.access_revoked_at;
        const bActive = b.status === "paid" && !b.access_revoked_at;
        if (aActive !== bActive) return aActive ? -1 : 1;
        return b.created_at.localeCompare(a.created_at);
      });
    return candidates[0]?.id === order.id;
  }

  function markSettingsDirty() {
    settingsDirtyRef.current = true;
    setSettingsDirty(true);
  }

  function changeTab(next: string) {
    if (settingsDirtyRef.current) {
      if (!window.confirm("Настройки курса изменены. Отменить несохранённые изменения?")) return;
      settingsDirtyRef.current = false;
      setSettingsDirty(false);
      if (settings) {
        setPriceDraft(String(settings.price_kopecks / 100));
        setFreeLessonsDraft(String(settings.trial_days?.length ?? 1));
      }
    }
    setActiveTab(next);
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.access_token || !data || savingSettings) return;
    const priceRubles = Number(priceDraft);
    const freeLessonCount = Number(freeLessonsDraft);
    if (!Number.isSafeInteger(priceRubles) || priceRubles < 1 || priceRubles > 1_000_000) {
      toast.error("Стоимость курса должна быть целым числом от 1 до 1 000 000 ₽");
      return;
    }
    if (
      !Number.isInteger(freeLessonCount) ||
      freeLessonCount < 1 ||
      freeLessonCount > maxFreeLessons
    ) {
      toast.error(`Укажите от 1 до ${maxFreeLessons} бесплатных уроков`);
      return;
    }
    const trialDays = lessonDays.slice(0, freeLessonCount);
    setSavingSettings(true);
    try {
      await updateCommerceSettings({
        data: {
          accessToken: session.access_token,
          trialDays,
          priceKopecks: priceRubles * 100,
        },
      });
      settingsDirtyRef.current = false;
      setSettingsDirty(false);
      toast.success("Настройки курса сохранены");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить настройки");
    } finally {
      setSavingSettings(false);
    }
  }

  async function confirm(order: Order) {
    if (!session?.access_token || busyOrderId || order.status !== "awaiting_confirmation") return;
    if (
      !window.confirm(
        `Вы проверили поступление ${rubles(order.total_kopecks)} по заказу №${order.order_number} и подтверждаете оплату?`,
      )
    )
      return;
    setBusyOrderId(order.id);
    try {
      await confirmCoursePayment({
        data: { accessToken: session.access_token, orderId: order.id },
      });
      toast.success("Оплата подтверждена, доступ к курсу обновлён");
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось подтвердить оплату");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function reject(order: Order) {
    if (!session?.access_token || busyOrderId || order.status !== "awaiting_confirmation") return;
    const reason = window.prompt("Укажите причину отклонения оплаты");
    if (!reason?.trim()) return;
    setBusyOrderId(order.id);
    try {
      await rejectCoursePayment({
        data: { accessToken: session.access_token, orderId: order.id, reason },
      });
      toast.success("Оплата отклонена");
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отклонить оплату");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function setStudentAccess(order: Order, paid: boolean) {
    if (!session?.access_token || busyOrderId) return;
    const action = paid ? "восстановить" : "отозвать";
    if (
      !window.confirm(
        `Вы действительно хотите ${action} доступ к курсу студенту ${order.student?.full_name ?? ""}? Исторический статус оплаты не изменится.`,
      )
    )
      return;
    setBusyOrderId(order.id);
    try {
      await setAdminStudentFullPayment({
        data: { accessToken: session.access_token, userId: order.user_id, paid },
      });
      toast.success(paid ? "Доступ к курсу восстановлен" : "Доступ к курсу отозван");
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось изменить доступ");
    } finally {
      setBusyOrderId(null);
    }
  }

  function clearFilters() {
    setFilters(emptyFilters);
  }

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        Загрузка оплат…
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="space-y-3 rounded-2xl border border-destructive/30 bg-card p-6 text-center">
        <p className="text-sm text-muted-foreground">
          Не удалось загрузить заказы и настройки оплаты.
        </p>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" /> Повторить загрузку
        </Button>
      </div>
    );
  }

  const openOrdersSettings = () => setActiveTab("settings");
  const paymentEnabled = Boolean(settings?.payment_enabled);
  const currentPrice = Number(settings?.price_kopecks ?? 0);

  return (
    <main className="container-page min-w-0 space-y-5 py-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Оплаты и курс</h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            Управление заказами и настройками доступа к курсу
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => void load()}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Обновить
        </Button>
      </header>

      <Tabs value={activeTab} onValueChange={changeTab} className="min-w-0 space-y-4">
        <TabsList className="flex h-auto w-full max-w-full justify-start gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1">
          <TabsTrigger value="orders">Заказы на оплату</TabsTrigger>
          <TabsTrigger value="settings">Настройки курса и оплаты</TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="space-y-4">
          {!paymentEnabled && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Приём оплаты по СБП выключен.</span>
              <button onClick={openOrdersSettings} className="font-semibold text-primary underline">
                Посмотреть настройки оплаты
              </button>
            </div>
          )}

          <section className="grid gap-3 sm:grid-cols-3">
            <MetricCard icon={<ShoppingCart />} title="Заказов" value={data?.counts.total ?? 0} />
            <MetricCard
              icon={<Clock3 />}
              title="Ожидают подтверждения"
              value={data?.counts.awaitingConfirmation ?? 0}
              tone="amber"
            />
            <MetricCard
              icon={<BadgeCheck />}
              title="Отмечены оплаченными"
              value={data?.counts.paid ?? 0}
              tone="green"
            />
          </section>

          <section className="grid min-w-0 gap-2 rounded-xl border border-border bg-card p-3 shadow-sm sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.4fr)_minmax(170px,1fr)_minmax(170px,1fr)_minmax(145px,0.8fr)_minmax(145px,0.8fr)_auto]">
            <label className="relative min-w-0">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-10 pl-9"
                value={filters.query}
                onChange={(event) => setFilters({ ...filters, query: event.target.value })}
                placeholder="Имя, логин или № заказа"
                aria-label="Поиск по студенту или заказу"
              />
            </label>
            <FilterSelect
              value={filters.payment}
              label="Статус оплаты"
              onChange={(payment) => setFilters({ ...filters, payment })}
              options={[
                ["all", "Все статусы оплаты"],
                ["awaiting_payment", "Ожидает оплаты"],
                ["awaiting_confirmation", "На проверке"],
                ["paid", "Оплачено"],
                ["rejected", "Отклонено"],
                ["cancelled", "Отменено"],
                ["refunded", "Возврат"],
              ]}
            />
            <FilterSelect
              value={filters.access}
              label="Статус доступа"
              onChange={(access) => setFilters({ ...filters, access })}
              options={[
                ["all", "Все статусы доступа"],
                ["limited", "Ограниченный доступ"],
                ["full", "Полный доступ"],
                ["revoked", "Доступ отозван"],
              ]}
            />
            <label className="flex min-w-0 items-center gap-2 rounded-md border border-input px-2 text-xs text-muted-foreground">
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span>С</span>
              <input
                className="min-w-0 bg-transparent text-sm text-foreground outline-none"
                type="date"
                value={filters.from}
                onChange={(event) => setFilters({ ...filters, from: event.target.value })}
                aria-label="Дата заказа от"
              />
            </label>
            <label className="flex min-w-0 items-center gap-2 rounded-md border border-input px-2 text-xs text-muted-foreground">
              <span>По</span>
              <input
                className="min-w-0 bg-transparent text-sm text-foreground outline-none"
                type="date"
                value={filters.to}
                onChange={(event) => setFilters({ ...filters, to: event.target.value })}
                aria-label="Дата заказа по"
              />
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              disabled={JSON.stringify(filters) === JSON.stringify(emptyFilters)}
            >
              <X className="h-4 w-4" /> Сбросить
            </Button>
          </section>

          <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="font-semibold">Заказы</h2>
              <span className="text-xs text-muted-foreground">
                Показано {filteredOrders.length}
              </span>
            </div>
            <div className="max-w-full overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-3 font-medium">№ заказа</th>
                    <th className="px-3 py-3 font-medium">Студент</th>
                    <th className="px-3 py-3 font-medium">Формат курса</th>
                    <th className="px-3 py-3 font-medium">Сумма</th>
                    <th className="px-3 py-3 font-medium">Оплата</th>
                    <th className="px-3 py-3 font-medium">Доступ</th>
                    <th className="px-3 py-3 font-medium">Дата заказа</th>
                    <th className="px-3 py-3 text-right font-medium">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="cursor-pointer hover:bg-primary/[0.03]"
                      onClick={() => setSelectedOrderId(order.id)}
                    >
                      <td className="px-3 py-3 font-semibold">#{order.order_number}</td>
                      <td className="px-3 py-3">
                        <span className="block font-medium">
                          {order.student?.full_name ?? "Студент"}
                        </span>
                        {order.student?.login && (
                          <span className="text-xs text-muted-foreground">
                            {order.student.login}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">{commerceOrderFormat(order.format)}</td>
                      <td className="px-3 py-3 font-medium tabular-nums">
                        {rubles(order.total_kopecks)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge kind="payment" value={order.status} />
                        {order.admin_recorded && (
                          <span className="mt-1 block text-[11px] text-violet-700">
                            Подтверждено администратором
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge kind="access" value={commerceOrderAccess(order)} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                        {dateTime(order.created_at)}
                      </td>
                      <td
                        className="px-3 py-3 text-right"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Действия по заказу ${order.order_number}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setSelectedOrderId(order.id)}>
                              Просмотреть заказ
                            </DropdownMenuItem>
                            {order.status === "awaiting_confirmation" && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={() => void confirm(order)}>
                                  Подтвердить оплату
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => void reject(order)}>
                                  Отклонить оплату
                                </DropdownMenuItem>
                              </>
                            )}
                            {order.status === "paid" && isCurrentAccessOrder(order) && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className={
                                    order.access_revoked_at
                                      ? "text-emerald-700"
                                      : "text-destructive"
                                  }
                                  onSelect={() =>
                                    void setStudentAccess(order, Boolean(order.access_revoked_at))
                                  }
                                >
                                  {order.access_revoked_at
                                    ? "Восстановить доступ студенту"
                                    : "Отозвать доступ студенту"}
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                  {!filteredOrders.length && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-sm text-muted-foreground">
                        {data?.orders.length
                          ? "Заказы по выбранным фильтрам не найдены"
                          : "Заказов пока нет"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="settings" className="space-y-4">
          {settings && (
            <div className="grid min-w-0 gap-4 xl:grid-cols-2">
              <form
                onSubmit={(event) => void saveSettings(event)}
                className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm"
              >
                <div>
                  <h2 className="text-lg font-semibold">Индивидуальный курс</h2>
                  <p className="text-sm text-muted-foreground">
                    Настройки для новых заказов и пробного доступа.
                  </p>
                </div>
                <label className="block space-y-1 text-sm font-medium">
                  Стоимость полного курса, ₽
                  <Input
                    type="number"
                    min="1"
                    max="1000000"
                    step="1"
                    required
                    value={priceDraft}
                    onChange={(event) => {
                      setPriceDraft(event.target.value);
                      markSettingsDirty();
                    }}
                    aria-label="Стоимость полного курса в рублях"
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Бесплатных уроков
                  <Input
                    type="number"
                    min="1"
                    max={maxFreeLessons}
                    step="1"
                    required
                    value={freeLessonsDraft}
                    onChange={(event) => {
                      setFreeLessonsDraft(event.target.value);
                      markSettingsDirty();
                    }}
                    aria-label="Количество бесплатных уроков"
                  />
                  <span className="block text-xs font-normal text-muted-foreground">
                    Уроки откроются студенту после регистрации. В курсе {courseLessonCount}{" "}
                    {pluralLessons(courseLessonCount)}.
                  </span>
                </label>
                <div className="rounded-lg bg-primary/5 px-3 py-3 text-sm font-medium text-primary">
                  {Math.min(Number(freeLessonsDraft) || 0, courseLessonCount)} бесплатных ·{" "}
                  {Math.max(0, courseLessonCount - (Number(freeLessonsDraft) || 0))} платных уроков
                </div>
                <p className="text-xs text-muted-foreground">
                  Новая цена применяется только к заказам, созданным после сохранения. Суммы прежних
                  заказов не меняются.
                </p>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={!settingsDirty || savingSettings || !maxFreeLessons}
                  >
                    {savingSettings ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Сохранить настройки
                  </Button>
                </div>
              </form>

              <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold">Оплата по СБП</h2>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${paymentEnabled ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}
                  >
                    {paymentEnabled ? "Включена" : "Выключена"}
                  </span>
                </div>
                <div className="grid gap-4 sm:grid-cols-[128px_minmax(0,1fr)] sm:items-center">
                  <div className="grid aspect-square w-32 place-items-center overflow-hidden rounded-xl border border-border bg-muted/40 p-2">
                    {settings.qr_path ? (
                      <img
                        src="/images/payment-sbp-qr.png"
                        alt="Действующий QR-код оплаты по СБП"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="text-center text-xs text-muted-foreground">
                        <QrCode className="mx-auto mb-2 h-8 w-8" />
                        QR-код не настроен
                      </div>
                    )}
                  </div>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">Получатель</dt>
                      <dd className="mt-1 font-medium">
                        {settings.recipient?.trim() || "Не указан"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Платёжные инструкции</dt>
                      <dd className="mt-1 whitespace-pre-wrap font-medium">
                        {settings.payment_instructions?.trim() || "Не настроены"}
                      </dd>
                    </div>
                  </dl>
                </div>
                {!paymentEnabled && (
                  <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      Чтобы включить приём платежей, в защищённой конфигурации должны быть заданы
                      QR-код, получатель, инструкции и утверждённые условия оплаты. Здесь
                      отображается текущее состояние; включение платежей из этого экрана недоступно.
                    </p>
                  </div>
                )}
                {paymentEnabled && ready && ready.missing.length > 0 && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    Проверьте конфигурацию оплаты: {ready.missing.join(", ")}.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Реквизиты и статус СБП доступны только для просмотра в этом разделе. Существующий
                  QR-код и реквизиты не изменяются.
                </p>
              </section>
            </div>
          )}

          <section className="flex gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Info className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-semibold">Доступ к курсу</h2>
              <p className="text-sm text-muted-foreground">
                Подтверждение оплаты открывает полный курс. Отзыв доступа не меняет исторический
                статус оплаты.
              </p>
            </div>
          </section>
        </TabsContent>
      </Tabs>

      <Sheet
        open={selectedOrderId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedOrderId(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {selectedOrder && (
            <>
              <SheetHeader className="mb-5 pr-8 text-left">
                <SheetTitle>Заказ №{selectedOrder.order_number}</SheetTitle>
                <SheetDescription>Создан {dateTime(selectedOrder.created_at)}</SheetDescription>
              </SheetHeader>
              <div className="space-y-4">
                <section className="rounded-xl border border-border p-4">
                  <div className="mb-3 flex items-center gap-2 font-semibold">
                    <UserRound className="h-4 w-4 text-primary" /> Студент
                  </div>
                  <p className="font-medium">{selectedOrder.student?.full_name ?? "Студент"}</p>
                  {selectedOrder.student?.login && (
                    <p className="text-sm text-muted-foreground">{selectedOrder.student.login}</p>
                  )}
                </section>
                <section className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-2">
                  <Detail
                    label="Формат обучения"
                    value={commerceOrderFormat(selectedOrder.format)}
                  />
                  <Detail label="Сумма заказа" value={rubles(selectedOrder.total_kopecks)} />
                  <Detail label="Дата создания" value={dateTime(selectedOrder.created_at)} />
                  <Detail
                    label="Способ оплаты"
                    value={
                      selectedOrder.admin_recorded
                        ? "Вручную администратором"
                        : selectedOrder.reported_at
                          ? "СБП · заявка студента"
                          : "Не указан в заказе"
                    }
                  />
                  {selectedOrder.discount_kopecks > 0 && (
                    <Detail label="Скидка" value={rubles(selectedOrder.discount_kopecks)} />
                  )}
                  {selectedOrder.bank_reference && (
                    <Detail label="Номер перевода" value={selectedOrder.bank_reference} />
                  )}
                </section>
                <section className="space-y-3 rounded-xl border border-border p-4">
                  <h3 className="font-semibold">Состояние заказа</h3>
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge kind="payment" value={selectedOrder.status} />
                    <StatusBadge kind="access" value={commerceOrderAccess(selectedOrder)} />
                  </div>
                  {selectedOrder.admin_recorded && (
                    <p className="text-sm font-medium text-violet-700">
                      Подтверждено администратором
                    </p>
                  )}
                  {selectedOrder.reported_at && (
                    <Detail
                      label="Студент сообщил об оплате"
                      value={dateTime(selectedOrder.reported_at)}
                    />
                  )}
                  {selectedOrder.paid_at && (
                    <Detail
                      label="Дата подтверждения оплаты"
                      value={dateTime(selectedOrder.paid_at)}
                    />
                  )}
                  {selectedOrder.reviewed_by && (
                    <Detail
                      label="Подтвердил"
                      value={selectedOrder.reviewer?.full_name ?? "Администратор"}
                    />
                  )}
                  {selectedOrder.access_revoked_at && (
                    <Detail
                      label="Доступ отозван"
                      value={`${dateTime(selectedOrder.access_revoked_at)}${selectedOrder.accessRevoker?.full_name ? ` · ${selectedOrder.accessRevoker.full_name}` : ""}`}
                    />
                  )}
                </section>
                {selectedOrder.payment_details && (
                  <section className="rounded-xl border border-border p-4">
                    <h3 className="mb-1 font-semibold">Сведения к платежу</h3>
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {selectedOrder.payment_details}
                    </p>
                  </section>
                )}
                {selectedOrder.admin_comment && (
                  <section className="rounded-xl border border-border p-4">
                    <h3 className="mb-1 font-semibold">Комментарий администратора</h3>
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {selectedOrder.admin_comment}
                    </p>
                  </section>
                )}
                {selectedOrder.status === "awaiting_confirmation" && (
                  <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                    <Button
                      disabled={busyOrderId === selectedOrder.id}
                      onClick={() => void confirm(selectedOrder)}
                    >
                      {busyOrderId === selectedOrder.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}{" "}
                      Подтвердить оплату
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busyOrderId === selectedOrder.id}
                      onClick={() => void reject(selectedOrder)}
                    >
                      <X className="h-4 w-4" /> Отклонить оплату
                    </Button>
                  </div>
                )}
                {selectedOrder.status === "paid" && isCurrentAccessOrder(selectedOrder) && (
                  <div className="border-t border-border pt-4">
                    <Button
                      variant={selectedOrder.access_revoked_at ? "default" : "destructive"}
                      disabled={busyOrderId === selectedOrder.id}
                      onClick={() =>
                        void setStudentAccess(
                          selectedOrder,
                          Boolean(selectedOrder.access_revoked_at),
                        )
                      }
                    >
                      {busyOrderId === selectedOrder.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : selectedOrder.access_revoked_at ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <X className="h-4 w-4" />
                      )}
                      {selectedOrder.access_revoked_at
                        ? "Восстановить доступ студенту"
                        : "Отозвать доступ студенту"}
                    </Button>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Действие меняет доступ студента, но сохраняет этот заказ как оплаченный.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </main>
  );
}

function MetricCard({
  icon,
  title,
  value,
  tone = "primary",
}: {
  icon: React.ReactNode;
  title: string;
  value: number;
  tone?: "primary" | "amber" | "green";
}) {
  const tones = {
    primary: "bg-primary/10 text-primary",
    amber: "bg-amber-100 text-amber-800",
    green: "bg-emerald-100 text-emerald-800",
  };
  return (
    <article className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tones[tone]}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{title}</p>
        <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      </div>
    </article>
  );
}

function FilterSelect({
  value,
  label,
  options,
  onChange,
}: {
  value: string;
  label: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm"
    >
      {options.map(([optionValue, optionLabel]) => (
        <option key={optionValue} value={optionValue}>
          {optionLabel}
        </option>
      ))}
    </select>
  );
}

function StatusBadge({ kind, value }: { kind: "payment" | "access"; value: string }) {
  const access = kind === "access";
  const label = access
    ? commerceOrderAccessLabel(value as "limited" | "full" | "revoked")
    : paymentStatusLabel(value);
  const tone = access
    ? value === "full"
      ? "bg-emerald-100 text-emerald-800"
      : value === "revoked"
        ? "bg-rose-100 text-rose-800"
        : "bg-slate-100 text-slate-700"
    : value === "paid"
      ? "bg-emerald-100 text-emerald-800"
      : value === "awaiting_confirmation"
        ? "bg-amber-100 text-amber-900"
        : value === "awaiting_payment"
          ? "bg-slate-100 text-slate-700"
          : "bg-rose-100 text-rose-800";
  const Icon = access
    ? value === "full"
      ? Check
      : value === "revoked"
        ? X
        : CreditCard
    : value === "paid"
      ? Check
      : value === "awaiting_confirmation"
        ? Clock3
        : Banknote;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-medium">{value}</p>
    </div>
  );
}

function pluralLessons(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "урок";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "урока";
  return "уроков";
}
