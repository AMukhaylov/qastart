import { hasOptionalTrackingConsent } from "@/lib/cookie-consent";

export const VK_PIXEL_ID = "3828525";

declare global {
  interface Window {
    _tmr?: Array<Record<string, unknown>>;
  }
}

export function trackVkGoal(goal: string) {
  if (typeof window === "undefined") return;
  if (!hasOptionalTrackingConsent()) return;
  const queue = window._tmr ?? (window._tmr = []);
  queue.push({ id: VK_PIXEL_ID, type: "reachGoal", goal });
}
