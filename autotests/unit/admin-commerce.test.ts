import assert from "node:assert/strict";
import test from "node:test";
import {
  commerceOrderAccess,
  commerceOrderAccessLabel,
  commerceOrderFormat,
  paymentStatusLabel,
} from "../../src/lib/admin-commerce.ts";

test("payment states use Russian labels instead of database values", () => {
  assert.equal(paymentStatusLabel("awaiting_payment"), "Ожидает оплаты");
  assert.equal(paymentStatusLabel("awaiting_confirmation"), "Ожидает подтверждения");
  assert.equal(paymentStatusLabel("paid"), "Оплачено");
  assert.equal(paymentStatusLabel("rejected"), "Отклонено");
  assert.equal(paymentStatusLabel("unexpected_state"), "Другой статус");
});

test("payment history and course access remain independent states", () => {
  assert.equal(commerceOrderAccess({ status: "paid" }), "full");
  assert.equal(
    commerceOrderAccess({ status: "paid", access_revoked_at: "2026-12-12T10:00:00Z" }),
    "revoked",
  );
  assert.equal(commerceOrderAccess({ status: "awaiting_confirmation" }), "limited");
  assert.equal(commerceOrderAccess({ status: "paid", user_id: null }), "account_removed");
  assert.equal(commerceOrderAccessLabel("full"), "Полный доступ");
  assert.equal(commerceOrderAccessLabel("revoked"), "Доступ отозван");
  assert.equal(commerceOrderAccessLabel("limited"), "Ограниченный доступ");
  assert.equal(commerceOrderAccessLabel("account_removed"), "Аккаунт удалён");
});

test("order formats are human-readable", () => {
  assert.equal(commerceOrderFormat("individual"), "Индивидуальный курс");
  assert.equal(commerceOrderFormat("group"), "Групповой курс");
  assert.equal(commerceOrderFormat("unknown"), "Формат не указан");
});
