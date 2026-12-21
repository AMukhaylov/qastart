import assert from "node:assert/strict";
import test from "node:test";
import {
  calculatePromotionDiscount,
  getPromotionPrice,
  getPromotionState,
  type PromotionTerms,
} from "../../src/lib/promotions.ts";

const now = new Date("2026-12-15T12:00:00.000Z");
const fixedPromotion: PromotionTerms = {
  enabled: true,
  startsAt: "2026-12-01T00:00:00.000Z",
  expiresAt: "2027-01-01T00:00:00.000Z",
  discountType: "fixed",
  discountKopecks: 100_000,
  discountPercent: null,
};

test("recognizes active, disabled, scheduled, and expired codes", () => {
  assert.equal(getPromotionState(fixedPromotion, now), "active");
  assert.equal(getPromotionState({ ...fixedPromotion, enabled: false }, now), "disabled");
  assert.equal(
    getPromotionState({ ...fixedPromotion, startsAt: "2026-12-16T00:00:00.000Z" }, now),
    "scheduled",
  );
  assert.equal(
    getPromotionState({ ...fixedPromotion, expiresAt: "2026-12-15T11:59:59.000Z" }, now),
    "expired",
  );
});

test("calculates a fixed 1,000 ₽ discount from the current 5,000 ₽ price", () => {
  assert.deepEqual(getPromotionPrice(500_000, fixedPromotion), {
    priceKopecks: 500_000,
    discountKopecks: 100_000,
    totalKopecks: 400_000,
  });
});

test("calculates percentage discounts and never makes a course free", () => {
  const percentPromotion = {
    ...fixedPromotion,
    discountType: "percent" as const,
    discountPercent: 20,
  };
  assert.equal(calculatePromotionDiscount(500_000, percentPromotion), 100_000);
  assert.equal(calculatePromotionDiscount(500, { ...fixedPromotion, discountKopecks: 900 }), 499);
});

test("rejects malformed course prices and percentage values", () => {
  assert.throws(() => calculatePromotionDiscount(0, fixedPromotion), /стоимость/i);
  assert.throws(
    () =>
      calculatePromotionDiscount(500_000, {
        ...fixedPromotion,
        discountType: "percent",
        discountPercent: 100,
      }),
    /скидки/i,
  );
});
