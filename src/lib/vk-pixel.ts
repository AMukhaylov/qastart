export const VK_PIXEL_ID = "3828525";
const sentGoalKeys = new Set<string>();

declare global {
  interface Window {
    _tmr?: Array<Record<string, unknown>>;
  }
}

export function trackVkGoal(goal: string) {
  if (typeof window === "undefined") return;
  const queue = window._tmr ?? (window._tmr = []);
  queue.push({ id: VK_PIXEL_ID, type: "reachGoal", goal });
}

export function trackVkGoalOnce(goal: string, dedupeKey: string) {
  if (typeof window === "undefined") return;
  const storageKey = `qastart:vk-goal:${goal}:${dedupeKey}`;
  if (sentGoalKeys.has(storageKey)) return;
  try {
    if (window.localStorage.getItem(storageKey) === "1") {
      sentGoalKeys.add(storageKey);
      return;
    }
    window.localStorage.setItem(storageKey, "1");
  } catch {
    // Queue the goal even if browser storage is unavailable.
  }
  sentGoalKeys.add(storageKey);
  trackVkGoal(goal);
}
