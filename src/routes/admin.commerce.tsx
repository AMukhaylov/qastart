import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, CircleDollarSign, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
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
  const load = useCallback(async () => {
    if (!session?.access_token) return;
    setBusy(true);
    try {
      setData(
        (await getAdminCommerceData({ data: { accessToken: session.access_token } })) as Data,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось загрузить оплаты");
    } finally {
      setBusy(false);
    }
  }, [session?.access_token]);
  useEffect(() => {
    void load();
  }, [load]);
  async function save(form: FormData) {
    if (!session?.access_token) return;
    const trialDays = form.getAll("trialDays").map(Number);
    if (trialDays.length === 0) {
      toast.error("Выбери хотя бы один бесплатный урок");
      return;
    }
    setBusy(true);
    try {
      await updateCommerceSettings({
        data: {
          accessToken: session.access_token,
          registrationEnabled: form.get("registrationEnabled") === "on",
          trialEnabled: form.get("trialEnabled") === "on",
          trialDays,
          trialArchieDailyLimit: Number(form.get("archieLimit") ?? 5),
          title: String(form.get("title") ?? ""),
          description: String(form.get("description") ?? ""),
          benefits: String(form.get("benefits") ?? "")
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean),
          priceKopecks: Math.round(Number(form.get("price") ?? 5000) * 100),
        },
      });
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
        action={(form) => void save(form)}
        className="grid gap-6 rounded-2xl border border-border bg-card p-6 lg:grid-cols-[1fr_320px]"
      >
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Индивидуальный курс</h2>
          <label className="block space-y-2">
            <Label>Заголовок</Label>
            <Input
              name="title"
              defaultValue={String(
                settings?.title ??
                  "Попробуй профессию тестировщика за 14 дней с личным наставником.",
              )}
            />
          </label>
          <label className="block space-y-2">
            <Label>Описание</Label>
            <textarea
              name="description"
              defaultValue={String(
                settings?.description ?? "Первые два урока бесплатно после регистрации.",
              )}
              className="min-h-24 w-full rounded-md border border-input bg-background p-3"
            />
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Бесплатные уроки</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Array.from({ length: 14 }, (_, index) => index + 1).map((day) => (
                <label key={day} className="flex items-center gap-2 rounded-lg border p-2 text-sm">
                  <input
                    name="trialDays"
                    type="checkbox"
                    value={day}
                    defaultChecked={
                      Array.isArray(settings?.trial_days)
                        ? (settings.trial_days as number[]).includes(day)
                        : day === 1 || day === 2
                    }
                  />
                  Урок {day}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Выбранные уроки откроются бесплатно сразу после регистрации.
            </p>
          </fieldset>
          <label className="block space-y-2">
            <Label>Что входит (по одной строке)</Label>
            <textarea
              name="benefits"
              defaultValue={
                Array.isArray(settings?.benefits) ? (settings?.benefits as string[]).join("\n") : ""
              }
              className="min-h-40 w-full rounded-md border border-input bg-background p-3"
            />
          </label>
          <label className="block space-y-2">
            <Label>Цена, ₽</Label>
            <Input
              name="price"
              type="number"
              min="1"
              step="1"
              defaultValue={Number(settings?.price_kopecks ?? 500000) / 100}
            />
          </label>
          <label className="block space-y-2">
            <Label>Лимит Арчи на бесплатный день</Label>
            <Input
              name="archieLimit"
              type="number"
              min="0"
              max="100"
              defaultValue={Number(settings?.trial_archie_daily_limit ?? 5)}
            />
          </label>
          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2">
              <input
                name="registrationEnabled"
                type="checkbox"
                defaultChecked={settings?.registration_enabled === true}
              />
              Самостоятельная регистрация
            </label>
            <label className="flex items-center gap-2">
              <input
                name="trialEnabled"
                type="checkbox"
                defaultChecked={settings?.trial_enabled === true}
              />
              Бесплатные уроки
            </label>
          </div>
          <Button type="submit" disabled={busy}>
            <Save className="h-4 w-4" />
            Сохранить
          </Button>
        </div>
        <aside className="space-y-4">
          <h2 className="text-xl font-semibold">Оплата по СБП</h2>
          <div className="grid aspect-square place-items-center rounded-2xl border-2 border-dashed border-border bg-muted/40 p-6 text-center">
            <div>
              <CircleDollarSign className="mx-auto h-16 w-16 text-muted-foreground" />
              <div className="mt-3 font-semibold">Заглушка QR-кода</div>
              <p className="mt-1 text-sm text-muted-foreground">
                Загрузите настоящий QR и реквизиты до включения приёма платежей.
              </p>
            </div>
          </div>
          <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            Приём оплаты сейчас выключен. Ученики не увидят фиктивные реквизиты.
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
                    Заказ №{order.order_number} · {order.student?.full_name ?? "Ученик"}
                  </h3>
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-sm">
                    {order.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {order.format === "individual" ? "Индивидуально" : "Группа"} ·{" "}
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
