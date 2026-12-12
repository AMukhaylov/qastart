import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import {
  getAdminCommerceData,
  updateCommerceSettings,
  confirmCoursePayment,
  rejectCoursePayment,
} from "@/server/commerce.functions";

export const Route = createFileRoute("/admin/commerce")({ component: AdminCommerce });
type Data = {
  settings: Record<string, unknown>;
  orders: Array<{
    id: string;
    order_number: number;
    status: string;
    format: string;
    total_kopecks: number;
    created_at: string;
    payment_details: string | null;
    admin_recorded?: boolean;
    access_revoked_at?: string | null;
    student: { full_name: string | null } | null;
  }>;
};
function rubles(kopecks: number) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(kopecks / 100);
}

function AdminCommerce() {
  const { session } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const settingsDirtyRef = useRef(false);
  const load = useCallback(
    async (quiet = false) => {
      if (!session?.access_token) return;
      if (quiet && settingsDirtyRef.current) return;
      if (!quiet) setBusy(true);
      try {
        const next = (await getAdminCommerceData({
          data: { accessToken: session.access_token },
        })) as Data;
        if (!quiet || !settingsDirtyRef.current) setData(next);
      } catch (error) {
        if (!quiet)
          toast.error(error instanceof Error ? error.message : "Не удалось загрузить оплаты");
      } finally {
        if (!quiet) setBusy(false);
      }
    },
    [session?.access_token],
  );
  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(() => load(true), {
    enabled: !busy && !settingsDirty,
  });
  async function save(form: FormData) {
    if (!session?.access_token) return;
    const freeLessonCount = Number(form.get("freeLessonCount"));
    if (!Number.isInteger(freeLessonCount) || freeLessonCount < 1 || freeLessonCount > 14) {
      toast.error("Укажи от 1 до 14 бесплатных уроков");
      return;
    }
    const trialDays = Array.from({ length: freeLessonCount }, (_, index) => index + 1);
    setBusy(true);
    try {
      await updateCommerceSettings({
        data: {
          accessToken: session.access_token,
          trialDays,
          priceKopecks: Math.round(Number(form.get("price") ?? 5000) * 100),
        },
      });
      settingsDirtyRef.current = false;
      setSettingsDirty(false);
      toast.success("Настройки предложения сохранены");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить");
    } finally {
      setBusy(false);
    }
  }
  async function confirm(orderId: string) {
    if (!session?.access_token) return;
    try {
      await confirmCoursePayment({ data: { accessToken: session.access_token, orderId } });
      toast.success("Оплата подтверждена, обучение активировано");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось подтвердить оплату");
    }
  }
  async function reject(orderId: string) {
    if (!session?.access_token) return;
    const reason = window.prompt("Причина отклонения платежа");
    if (!reason?.trim()) return;
    try {
      await rejectCoursePayment({ data: { accessToken: session.access_token, orderId, reason } });
      toast.success("Оплата отклонена");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отклонить оплату");
    }
  }
  const settings = data?.settings as Record<string, unknown> | undefined;
  return (
    <main className="container-page space-y-6 py-8">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-primary">АДМИНИСТРИРОВАНИЕ</div>
          <h1 className="mt-1 text-3xl font-bold">Предложение и оплаты</h1>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={busy}>
          <RefreshCw className="h-4 w-4" />
          Обновить
        </Button>
      </div>
      <form
        key={JSON.stringify(settings ?? {})}
        action={(form) => void save(form)}
        onChange={() => {
          settingsDirtyRef.current = true;
          setSettingsDirty(true);
        }}
        className="grid gap-6 rounded-2xl border border-border bg-card p-6 lg:grid-cols-[1fr_320px]"
      >
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Индивидуальный курс</h2>
          <label className="block space-y-2">
            <Label htmlFor="freeLessonCount">Количество бесплатных уроков</Label>
            <Input
              id="freeLessonCount"
              name="freeLessonCount"
              type="number"
              min="1"
              max="14"
              step="1"
              required
              defaultValue={
                Array.isArray(settings?.trial_days) && settings.trial_days.length > 0
                  ? settings.trial_days.length
                  : 1
              }
            />
            <p className="text-xs text-muted-foreground">
              Бесплатный доступ откроется к первым указанным урокам после регистрации.
            </p>
          </label>
          <label className="block space-y-2">
            <Label htmlFor="price">Цена, ₽</Label>
            <Input
              id="price"
              name="price"
              type="number"
              min="1"
              step="1"
              required
              defaultValue={Number(settings?.price_kopecks ?? 500000) / 100}
            />
          </label>
          <Button type="submit" disabled={busy}>
            <Save className="h-4 w-4" />
            Сохранить
          </Button>
        </div>
        <aside className="space-y-4">
          <h2 className="text-xl font-semibold">Оплата по СБП</h2>
          <div className="rounded-2xl border border-border bg-white p-3">
            <img
              src="/images/payment-sbp-qr.png"
              alt="QR-код для оплаты по СБП"
              className="aspect-square w-full rounded-xl object-contain"
            />
          </div>
          <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            Приём оплаты пока выключен. Перед включением нужно указать получателя и платёжные
            инструкции.
          </p>
          <div className="rounded-xl border p-4 text-sm">
            <div className="font-semibold">Текущая цена</div>
            <div className="mt-1 text-2xl font-bold">
              {rubles(Number(settings?.price_kopecks ?? 500000))}
            </div>
          </div>
        </aside>
      </form>
      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Заказы на оплату</h2>
        {!data?.orders.length ? (
          <div className="rounded-2xl border p-8 text-center text-muted-foreground">
            Заказов пока нет
          </div>
        ) : (
          data.orders.map((order) => (
            <article
              key={order.id}
              className="grid gap-4 rounded-2xl border bg-card p-5 md:grid-cols-[1fr_auto]"
            >
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="font-bold">
                    Заказ №{order.order_number} · {order.student?.full_name ?? "Студент"}
                  </h3>
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-sm">
                    {order.status}
                  </span>
                  {order.admin_recorded && (
                    <span className="rounded-full bg-violet-100 px-3 py-1 text-sm text-violet-800">
                      Отмечено администратором
                    </span>
                  )}
                  {order.access_revoked_at && (
                    <span className="rounded-full bg-rose-100 px-3 py-1 text-sm text-rose-800">
                      Доступ отозван
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {order.format === "individual" ? "Индивидуально" : "Поток"} ·{" "}
                  {rubles(order.total_kopecks)} ·{" "}
                  {new Date(order.created_at).toLocaleString("ru-RU")}
                </p>
                {order.payment_details && (
                  <p className="mt-2">Данные платежа: {order.payment_details}</p>
                )}
              </div>
              {order.status === "awaiting_confirmation" && (
                <div className="flex items-center gap-2">
                  <Button onClick={() => void confirm(order.id)}>
                    <Check className="h-4 w-4" />
                    Подтвердить
                  </Button>
                  <Button variant="outline" onClick={() => void reject(order.id)}>
                    Отклонить
                  </Button>
                </div>
              )}
            </article>
          ))
        )}
      </section>
    </main>
  );
}
