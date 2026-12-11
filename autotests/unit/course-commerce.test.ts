import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateOrderTotal,
  canTransitionPayment,
  courseLessonEntitled,
  salesReadiness,
} from "../../src/lib/course-commerce.ts";

const now = new Date("2026-12-07T22:00:00.000Z");

test("trial grants only configured lesson after email confirmation", () => {
  const enrollment = {
    kind: "trial" as const,
    status: "trial" as const,
    startsAt: null,
    accessUntil: null,
  };
  const input = {
    enrollment,
    emailConfirmed: true,
    trialEnabled: true,
    trialDays: [1],
    legacyDay: 0,
    now,
  };
  assert.equal(courseLessonEntitled({ ...input, day: 1 }), true);
  assert.equal(courseLessonEntitled({ ...input, day: 2 }), false);
  assert.equal(courseLessonEntitled({ ...input, day: 1, emailConfirmed: false }), false);
});

test("course days unlock in order from Moscow start and stop at expiration", () => {
  const enrollment = {
    kind: "individual" as const,
    status: "active" as const,
    startsAt: "2026-12-06T21:00:00.000Z",
    accessUntil: "2026-12-21T21:00:00.000Z",
  };
  const base = {
    enrollment,
    emailConfirmed: true,
    trialEnabled: true,
    trialDays: [1],
    legacyDay: 0,
    now,
  };
  assert.equal(courseLessonEntitled({ ...base, day: 1 }), true);
  assert.equal(courseLessonEntitled({ ...base, day: 2 }), true);
  assert.equal(courseLessonEntitled({ ...base, day: 14 }), false);
  assert.equal(
    courseLessonEntitled({ ...base, day: 2, now: new Date("2026-12-22T00:00:00Z") }),
    false,
  );
});

test("order totals use kopecks and reject impossible discounts", () => {
  assert.equal(calculateOrderTotal(500000, 50000), 450000);
  assert.throws(() => calculateOrderTotal(5000, 5000));
});

test("payment transitions prevent self approval and repeated confirmation", () => {
  assert.equal(canTransitionPayment("awaiting_payment", "awaiting_confirmation"), true);
  assert.equal(canTransitionPayment("awaiting_payment", "paid"), false);
  assert.equal(canTransitionPayment("awaiting_confirmation", "rejected"), true);
  assert.equal(canTransitionPayment("rejected", "awaiting_confirmation"), true);
  assert.equal(canTransitionPayment("paid", "paid"), false);
});

test("sales remain disabled until all real payment and legal details exist", () => {
  assert.equal(
    salesReadiness({
      paymentEnabled: true,
      qrPath: null,
      recipient: "",
      instruction: "",
      approvedLegalVersion: null,
    }).available,
    false,
  );
  assert.equal(
    salesReadiness({
      paymentEnabled: true,
      qrPath: "payments/qr.png",
      recipient: "Самозанятый",
      instruction: "Переведи по QR",
      approvedLegalVersion: "legal-v1",
    }).available,
    true,
  );
});
