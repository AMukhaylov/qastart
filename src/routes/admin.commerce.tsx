import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Banknote,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  Save,
  Search,
  ShoppingCart,
  UserRound,
  X,
  ImagePlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  getAdminCommerceData,
  updateCommerceSettings,
  confirmCoursePayment,
  rejectCoursePayment,
  savePromotionCode,
  uploadPromotionIllustration,
} from "@/server/commerce.functions";
import { setAdminStudentFullPayment } from "@/server/students.functions";

export const Route = createFileRoute("/admin/commerce")({ component: AdminCommerce });

type Profile = { full_name: string | null; login: string | null };
type Order = {
  id: string;
  order_number: number;
  user_id: string | null;
  status: string;
  format: string;
  total_kopecks: number;
  price_kopecks: number;
  discount_kopecks: number;
  promo_code: string | null;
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
  promotions: Promotion[];
  orders: Order[];
};
type Promotion = {
  code: string;
  campaign_name: string;
  discount_type: "fixed" | "percent";
  discount_kopecks: number;
  discount_percent: number | null;
  starts_at: string;
  expires_at: string | null;
  enabled: boolean;
  banner_enabled: boolean;
  banner_title: string;
  banner_subtitle: string;
  banner_image_path: string | null;
  max_uses: number | null;
  applied_users: number;
  paid_orders: number;
  discount_total_kopecks: number;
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

function moscowDateTimeInput(value: string | null) {
  if (!value) return "";
  return new Date(Date.parse(value) + 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

function moscowDateTimeToIso(value: string) {
  const [date, time] = value.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - 3, minute)).toISOString();
}

function AdminCommerce() {
  const { session } = useAuth();
  const [data, setData] = useState<Data | null>(null);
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
  const [promotionDraft, setPromotionDraft] = useState<Promotion | null>(null);
  const [savingPromotion, setSavingPromotion] = useState(false);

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
        })) as unknown as Data;
        if (settingsDirtyRef.current) return;
        setData(next);
        setPromotionDraft((current) => current ?? next.promotions[0] ?? null);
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
  const maxFreeLessons = Math.min(lessonDays.length, 14);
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
    if (!order.user_id) return false;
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

  async function savePromotion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.access_token || !promotionDraft || savingPromotion) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const starts = String(fields.get("promo-start") || "");
    const expires = String(fields.get("promo-end") || "");
    const discountRubles = Number(fields.get("promo-discount-rubles") || 0);
    const percent = Number(fields.get("promo-discount-percent") || 0);
    const maxUsesValue = String(fields.get("promo-max-uses") || "").trim();
    setSavingPromotion(true);
    try {
      await savePromotionCode({
        data: {
          accessToken: session.access_token,
          code: String(fields.get("promo-code") || ""),
          campaignName: String(fields.get("promo-name") || ""),
          discountType: String(fields.get("promo-type") || "fixed") as "fixed" | "percent",
          discountKopecks:
            String(fields.get("promo-type")) === "fixed" ? Math.round(discountRubles * 100) : 1,
          discountPercent: percent || null,
          startsAt: moscowDateTimeToIso(starts),
          expiresAt: expires ? moscowDateTimeToIso(expires) : null,
          enabled: fields.get("promo-enabled") === "on",
          bannerEnabled: fields.get("promo-banner-enabled") === "on",
          bannerTitle: String(fields.get("promo-title") || ""),
          bannerSubtitle: String(fields.get("promo-subtitle") || ""),
          bannerImagePath: promotionDraft.banner_image_path || null,
          maxUses: maxUsesValue ? Number(maxUsesValue) : null,
        },
      });
      toast.success("Акция сохранена");
      setPromotionDraft(null);
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить акцию");
    } finally {
      setSavingPromotion(false);
    }
  }

  async function uploadPromotionImage(file: File | undefined) {
    if (!file || !session?.access_token || !promotionDraft) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Можно загрузить PNG, JPEG или WebP");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Размер изображения не должен превышать 5 МБ");
      return;
    }
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Не удалось прочитать изображение"));
        reader.readAsDataURL(file);
      });
      const result = await uploadPromotionIllustration({
        data: {
          accessToken: session.access_token,
          fileName: file.name,
          contentType: file.type as "image/png" | "image/jpeg" | "image/webp",
          base64,
        },
      });
      setPromotionDraft({ ...promotionDraft, banner_image_path: result.path });
      toast.success("Иллюстрация загружена. Сохрани акцию, чтобы применить её.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось загрузить изображение");
    }
  }

  async function confirm(order: Order) {
    if (
      !session?.access_token ||
      !order.user_id ||
      busyOrderId ||
      order.status !== "awaiting_confirmation"
    )
      return;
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
    if (
      !session?.access_token ||
      !order.user_id ||
      busyOrderId ||
      order.status !== "awaiting_confirmation"
    )
      return;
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
    if (!session?.access_token || !order.user_id || busyOrderId) return;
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

  return (
    <main className="container-page min-w-0 space-y-5 py-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Оплаты и курс</h1>
        </div>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => void load()}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Обновить
        </Button>
      </header>

      {settings && (
        <section
          className="grid min-w-0 gap-3 lg:grid-cols-2"
          aria-label="Настройки курса и оплата"
        >
          <form
            onSubmit={(event) => void saveSettings(event)}
            className="rounded-xl border border-border bg-card p-4 shadow-sm"
          >
            <h2 className="text-lg font-semibold">Настройки курса</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-medium">
                Стоимость курса, ₽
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
                  aria-label="Стоимость курса в рублях"
                  className="h-10"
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
                  className="h-10"
                />
              </label>
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                type="submit"
                size="sm"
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

          <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <h2 className="text-lg font-semibold">Оплата по СБП</h2>
            <div className="mt-2 flex h-[184px] items-center justify-center rounded-lg bg-primary/[0.03]">
              <img
                src="/images/payment-sbp-qr.png"
                alt="Действующий QR-код оплаты по СБП"
                className="h-44 w-44 object-contain"
              />
            </div>
          </section>
        </section>
      )}

      <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Промокоды и акции</h2>
            <p className="text-sm text-muted-foreground">
              Настройки скидок, баннера и статистики применений.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={promotionDraft?.code ?? ""}
              onChange={(event) =>
                setPromotionDraft(
                  data?.promotions.find((p) => p.code === event.target.value) ?? null,
                )
              }
              aria-label="Выбрать промокод"
            >
              {!data?.promotions.length && <option value="">Новая акция</option>}
              {data?.promotions.map((promo) => (
                <option key={promo.code} value={promo.code}>
                  {promo.code} · {promo.campaign_name}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setPromotionDraft({
                  code: "",
                  campaign_name: "",
                  discount_type: "fixed",
                  discount_kopecks: 0,
                  discount_percent: null,
                  starts_at: new Date().toISOString(),
                  expires_at: null,
                  enabled: false,
                  banner_enabled: false,
                  banner_title: "",
                  banner_subtitle: "",
                  banner_image_path: null,
                  max_uses: null,
                  applied_users: 0,
                  paid_orders: 0,
                  discount_total_kopecks: 0,
                })
              }
            >
              Создать промокод
            </Button>
          </div>
        </div>
        {promotionDraft && (
          <form
            key={promotionDraft.code || "new-promotion"}
            onSubmit={(event) => void savePromotion(event)}
            className="grid gap-3 rounded-xl bg-primary/[0.03] p-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <label className="space-y-1 text-sm font-medium">
              Промокод
              <Input name="promo-code" required maxLength={40} defaultValue={promotionDraft.code} />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Название акции
              <Input
                name="promo-name"
                required
                maxLength={120}
                defaultValue={promotionDraft.campaign_name}
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Тип скидки
              <select
                name="promo-type"
                defaultValue={promotionDraft.discount_type}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              >
                <option value="fixed">Фиксированная</option>
                <option value="percent">Процентная</option>
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              Скидка, ₽ (для фиксированной)
              <Input
                name="promo-discount-rubles"
                type="number"
                min="1"
                step="1"
                defaultValue={
                  promotionDraft.discount_kopecks ? promotionDraft.discount_kopecks / 100 : ""
                }
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Скидка, % (для процентной)
              <Input
                name="promo-discount-percent"
                type="number"
                min="1"
                max="99"
                step="1"
                defaultValue={promotionDraft.discount_percent ?? ""}
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Начало акции (Москва)
              <Input
                name="promo-start"
                type="datetime-local"
                required
                defaultValue={moscowDateTimeInput(promotionDraft.starts_at)}
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Окончание (Москва)
              <Input
                name="promo-end"
                type="datetime-local"
                defaultValue={moscowDateTimeInput(promotionDraft.expires_at)}
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Максимум применений
              <Input
                name="promo-max-uses"
                type="number"
                min="1"
                step="1"
                placeholder="Без ограничений"
                defaultValue={promotionDraft.max_uses ?? ""}
              />
            </label>
            <label className="space-y-1 text-sm font-medium lg:col-span-2">
              Заголовок баннера
              <Input
                name="promo-title"
                maxLength={180}
                defaultValue={promotionDraft.banner_title}
              />
            </label>
            <label className="space-y-1 text-sm font-medium lg:col-span-2">
              Подзаголовок баннера
              <Input
                name="promo-subtitle"
                maxLength={240}
                defaultValue={promotionDraft.banner_subtitle}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input name="promo-enabled" type="checkbox" defaultChecked={promotionDraft.enabled} />
              Промокод включён
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                name="promo-banner-enabled"
                type="checkbox"
                defaultChecked={promotionDraft.banner_enabled}
              />
              Показывать баннер
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
                <ImagePlus className="h-4 w-4 text-primary" />
                Загрузить иллюстрацию
                <input
                  className="sr-only"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => void uploadPromotionImage(event.target.files?.[0])}
                />
              </label>
              {promotionDraft.banner_image_path && (
                <img
                  src={promotionDraft.banner_image_path}
                  alt="Предпросмотр иллюстрации акции"
                  className="h-12 w-24 rounded-lg border object-cover"
                />
              )}
              <Button type="submit" size="sm" disabled={savingPromotion}>
                {savingPromotion ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Сохранить акцию
              </Button>
            </div>
          </form>
        )}
        {data?.promotions.length ? (
          <div className="grid gap-2 sm:grid-cols-3">
            {data.promotions.map((promo) => (
              <article key={promo.code} className="rounded-lg border border-border p-3 text-sm">
                <p className="font-semibold">
                  {promo.code} · {promo.enabled ? "Включён" : "Отключён"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Применили: {promo.applied_users} · Оплачено: {promo.paid_orders}
                </p>
                <p className="text-muted-foreground">
                  Скидок выдано: {rubles(promo.discount_total_kopecks)}
                </p>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <div className="space-y-4">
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
              ["account_removed", "Аккаунт удалён"],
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
            <span className="text-xs text-muted-foreground">Показано {filteredOrders.length}</span>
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
                        {order.student?.full_name ?? (order.user_id ? "Студент" : "Аккаунт удалён")}
                      </span>
                      {order.student?.login && (
                        <span className="text-xs text-muted-foreground">{order.student.login}</span>
                      )}
                    </td>
                    <td className="px-3 py-3">{commerceOrderFormat(order.format)}</td>
                    <td className="px-3 py-3 font-medium tabular-nums">
                      {order.discount_kopecks > 0 ? (
                        <div className="space-y-0.5">
                          <div className="text-xs text-muted-foreground">
                            {rubles(order.price_kopecks)}
                          </div>
                          <div className="text-xs font-medium text-primary">
                            {order.promo_code} · −{rubles(order.discount_kopecks)}
                          </div>
                          <div>{rubles(order.total_kopecks)}</div>
                        </div>
                      ) : (
                        rubles(order.total_kopecks)
                      )}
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
                          {order.user_id && order.status === "awaiting_confirmation" && (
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
                                  order.access_revoked_at ? "text-emerald-700" : "text-destructive"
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
      </div>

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
                  <p className="font-medium">
                    {selectedOrder.student?.full_name ??
                      (selectedOrder.user_id ? "Студент" : "Аккаунт удалён")}
                  </p>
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
                  <Detail
                    label="Первоначальная стоимость"
                    value={rubles(selectedOrder.price_kopecks)}
                  />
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
                  {selectedOrder.promo_code && (
                    <Detail label="Промокод" value={selectedOrder.promo_code} />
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
                {selectedOrder.user_id && selectedOrder.status === "awaiting_confirmation" && (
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
    ? commerceOrderAccessLabel(value as "limited" | "full" | "revoked" | "account_removed")
    : paymentStatusLabel(value);
  const tone = access
    ? value === "full"
      ? "bg-emerald-100 text-emerald-800"
      : value === "revoked" || value === "account_removed"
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
      : value === "revoked" || value === "account_removed"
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
