import { PAYMENT_LABELS, type PaymentStatus } from "./course-commerce.ts";

export type CommerceOrderAccess = "limited" | "full" | "revoked" | "account_removed";

export function paymentStatusLabel(status: string) {
  return PAYMENT_LABELS[status as PaymentStatus] ?? "Другой статус";
}

export function commerceOrderAccess(order: {
  status: string;
  access_revoked_at?: string | null;
  user_id?: string | null;
}): CommerceOrderAccess {
  if ("user_id" in order && !order.user_id) return "account_removed";
  if (order.access_revoked_at) return "revoked";
  return order.status === "paid" ? "full" : "limited";
}

export function commerceOrderAccessLabel(access: CommerceOrderAccess) {
  if (access === "full") return "Полный доступ";
  if (access === "revoked") return "Доступ отозван";
  if (access === "account_removed") return "Аккаунт удалён";
  return "Ограниченный доступ";
}

export function commerceOrderFormat(format: string) {
  if (format === "individual") return "Индивидуальный курс";
  if (format === "group") return "Групповой курс";
  return "Формат не указан";
}
