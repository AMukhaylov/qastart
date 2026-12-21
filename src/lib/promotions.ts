export type PromotionTerms = {
  enabled: boolean;
  startsAt: string;
  expiresAt: string | null;
  discountType: "fixed" | "percent";
  discountKopecks: number;
  discountPercent: number | null;
};

export type PromotionState = "disabled" | "scheduled" | "expired" | "active";

export function getPromotionState(promotion: PromotionTerms, now = new Date()): PromotionState {
  if (!promotion.enabled) return "disabled";
  const startsAt = Date.parse(promotion.startsAt);
  if (!Number.isFinite(startsAt) || startsAt > now.getTime()) return "scheduled";
  if (promotion.expiresAt) {
    const expiresAt = Date.parse(promotion.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) return "expired";
  }
  return "active";
}

export function calculatePromotionDiscount(priceKopecks: number, promotion: PromotionTerms) {
  if (!Number.isSafeInteger(priceKopecks) || priceKopecks <= 0) {
    throw new Error("Некорректная стоимость курса");
  }
  if (promotion.discountType === "percent") {
    if (
      !Number.isInteger(promotion.discountPercent) ||
      promotion.discountPercent! < 1 ||
      promotion.discountPercent! > 99
    ) {
      throw new Error("Некорректный размер скидки");
    }
    return Math.min(
      Math.floor((priceKopecks * promotion.discountPercent!) / 100),
      priceKopecks - 1,
    );
  }
  if (!Number.isSafeInteger(promotion.discountKopecks) || promotion.discountKopecks <= 0) {
    throw new Error("Некорректный размер скидки");
  }
  return Math.min(promotion.discountKopecks, priceKopecks - 1);
}

export function getPromotionPrice(priceKopecks: number, promotion: PromotionTerms) {
  const discountKopecks = calculatePromotionDiscount(priceKopecks, promotion);
  return {
    priceKopecks,
    discountKopecks,
    totalKopecks: priceKopecks - discountKopecks,
  };
}
