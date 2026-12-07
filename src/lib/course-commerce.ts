export type PaymentStatus =
  | "awaiting_payment"
  | "awaiting_confirmation"
  | "paid"
  | "rejected"
  | "cancelled"
  | "refunded";

export type Enrollment = {
  kind: "legacy" | "trial" | "individual" | "group";
  status: "trial" | "pending_start" | "active" | "completed" | "revoked";
  startsAt: string | null;
  accessUntil: string | null;
};

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  awaiting_payment: "Ожидает оплаты",
  awaiting_confirmation: "Ожидает подтверждения",
  paid: "Оплачено",
  rejected: "Отклонено",
  cancelled: "Отменено",
  refunded: "Возврат",
};

// Store and calculate money in integer kopecks, never floating-point rubles.
export function calculateOrderTotal(price: number, discount: number) {
  if (
    !Number.isSafeInteger(price) ||
    price <= 0 ||
    !Number.isSafeInteger(discount) ||
    discount < 0 ||
    discount >= price
  ) {
    throw new Error("Некорректная стоимость или скидка");
  }
  return price - discount;
}

const transitions: Record<PaymentStatus, readonly PaymentStatus[]> = {
  awaiting_payment: ["awaiting_confirmation", "cancelled"],
  awaiting_confirmation: ["paid", "rejected", "cancelled"],
  rejected: ["awaiting_confirmation", "cancelled"],
  paid: ["refunded"],
  cancelled: [],
  refunded: [],
};

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus) {
  return transitions[from].includes(to);
}

export function courseLessonEntitled(input: {
  enrollment: Enrollment | null;
  day: number;
  emailConfirmed: boolean;
  trialEnabled: boolean;
  trialDays: number[];
  legacyDay: number;
  now: Date;
}) {
  const { enrollment: e, day, now } = input;
  if (!e || !Number.isInteger(day) || day < 1 || day > 14 || e.status === "revoked") return false;
  if (e.kind === "legacy") return day <= input.legacyDay;
  if (e.kind === "trial") {
    return (
      e.status === "trial" &&
      input.emailConfirmed &&
      input.trialEnabled &&
      input.trialDays.includes(day)
    );
  }
  if (!["active", "completed"].includes(e.status) || !e.startsAt || !e.accessUntil) return false;
  const start = Date.parse(e.startsAt);
  const end = Date.parse(e.accessUntil);
  if (!Number.isFinite(start) || !Number.isFinite(end) || now.getTime() >= end) return false;
  // Start dates are Moscow midnight; a course day is exactly 24h (no DST).
  return now.getTime() >= start + (day - 1) * 86_400_000;
}

export function salesReadiness(settings: {
  paymentEnabled: boolean;
  qrPath: string | null;
  recipient: string;
  instruction: string;
  approvedLegalVersion: string | null;
}) {
  const missing: string[] = [];
  if (!settings.qrPath) missing.push("QR-код СБП");
  if (!settings.recipient.trim()) missing.push("Данные получателя");
  if (!settings.instruction.trim()) missing.push("Инструкция по оплате");
  if (!settings.approvedLegalVersion) missing.push("Утверждённые условия оплаты и оферта");
  return { available: settings.paymentEnabled && missing.length === 0, missing };
}
