export const COOKIE_CONSENT_KEY = "qastart:cookie-consent:v1";
export const COOKIE_CONSENT_CHANGE_EVENT = "qastart:cookie-consent-change";
export const COOKIE_CONSENT_OPEN_EVENT = "qastart:cookie-consent-open";

export function hasOptionalTrackingConsent() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(COOKIE_CONSENT_KEY) === "all";
  } catch {
    return false;
  }
}

export function readCookieChoice(): "all" | "necessary" | null {
  if (typeof window === "undefined") return null;
  try {
    const choice = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    return choice === "all" || choice === "necessary" ? choice : null;
  } catch {
    return null;
  }
}

export function setCookieChoice(choice: "all" | "necessary") {
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, choice);
  } catch {
    // Keep the current-page selection usable when browser storage is blocked.
  }
  window.dispatchEvent(new Event(COOKIE_CONSENT_CHANGE_EVENT));
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(COOKIE_CONSENT_OPEN_EVENT));
}
