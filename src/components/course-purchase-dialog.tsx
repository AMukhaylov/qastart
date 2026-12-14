import { useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Copy,
  HeartHandshake,
  MessageCircle,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { submitStudentPaymentRequest } from "@/server/student-payment.functions";

export type PaymentRequestStatus = "awaiting_confirmation" | "confirmed" | "rejected" | null;

type CoursePurchaseDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string | null;
  studentName: string;
  coursePriceKopecks: number;
  paymentRequestStatus: PaymentRequestStatus;
  hasFullCourseAccess: boolean;
  isPostTrialLesson?: boolean;
  firstName?: string;
  onPaymentRequestSubmitted: () => void;
};

export function CoursePurchaseDialog({
  open,
  onOpenChange,
  accessToken,
  studentName,
  coursePriceKopecks,
  paymentRequestStatus,
  hasFullCourseAccess,
  isPostTrialLesson = false,
  firstName = "",
  onPaymentRequestSubmitted,
}: CoursePurchaseDialogProps) {
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const paymentRequestPending = paymentRequestStatus === "awaiting_confirmation";
  const paymentRequestRejected = paymentRequestStatus === "rejected";
  const paymentIsConfirmed = paymentRequestStatus === "confirmed" || hasFullCourseAccess;

  async function submitPaymentRequest() {
    if (!accessToken || paymentSubmitting || paymentRequestPending || paymentIsConfirmed) return;
    setPaymentSubmitting(true);
    try {
      await submitStudentPaymentRequest({ data: { accessToken } });
      onPaymentRequestSubmitted();
      onOpenChange(false);
      toast.success("Заявка отправлена. Наставник проверит оплату.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отправить заявку");
    } finally {
      setPaymentSubmitting(false);
    }
  }

  async function copyPaymentMemo() {
    try {
      await navigator.clipboard.writeText(`Оплата QA Start, ${studentName}`);
      toast.success("Комментарий к платежу скопирован");
    } catch {
      toast.error("Не удалось скопировать комментарий");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
                label: "Индивидуальное обучение — без ожидания набора группы",
              },
              { icon: BookOpen, label: "14 интерактивных уроков с практическими заданиями" },
              { icon: Users, label: "2 индивидуальные консультации с QA-инженером по часу каждая" },
              { icon: ClipboardCheck, label: "9 домашних заданий с персональной проверкой" },
              { icon: MessageCircle, label: "Поддержка наставника и ИИ-помощника Арчи" },
              { icon: Award, label: "Сертификат после успешного завершения курса" },
            ].map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 rounded-xl bg-primary/[0.04] p-3">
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
              }).format(coursePriceKopecks / 100)}
            </div>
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
                <span className="min-w-0 break-words">Оплата QA Start, {studentName}</span>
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
  );
}
