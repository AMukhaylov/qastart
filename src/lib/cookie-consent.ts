export type CookieConsentChoice = "necessary" | "all";

export const COOKIE_CONSENT_KEY = "qastart:cookie-consent:v1";
export const COOKIE_CONSENT_EVENT = "qastart:cookie-consent-change";
export const COOKIE_SETTINGS_EVENT = "qastart:open-cookie-settings";
let volatileChoice: CookieConsentChoice | null = null;

export function parseCookieConsent(value: string | null): CookieConsentChoice | null {
  return value === "necessary" || value === "all" ? value : null;
}

export function getCookieConsent(): CookieConsentChoice | null {
  if (typeof window === "undefined") return null;
  try {
    return parseCookieConsent(window.localStorage.getItem(COOKIE_CONSENT_KEY));
  } catch {
    return volatileChoice;
  }
}

export function hasOptionalTrackingConsent() {
  return getCookieConsent() === "all";
}

export function setCookieConsent(choice: CookieConsentChoice) {
  volatileChoice = choice;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, choice);
  } catch {
    // Keep the choice active for this page even when persistent storage is blocked.
  }
  if (choice === "all") enableOptionalTracking();
  else disableOptionalTracking();
  window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: choice }));
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));
}

export function enableOptionalTracking() {
  const queue = window._tmr ?? (window._tmr = []);
  if (document.getElementById("tmr-code")) return;
  queue.push({ id: "3828525", type: "pageView", start: Date.now() });
  const script = document.createElement("script");
  script.id = "tmr-code";
  script.async = true;
  script.src = "https://top-fwz1.mail.ru/js/code.js";
  document.head.append(script);
}

export function disableOptionalTracking() {
  document.getElementById("tmr-code")?.remove();
  window._tmr = [];

  // Mail.ru's counter cookies can be removed for the current site; third-party
  // cookies owned by the counter domain are outside this site's control.
  for (const name of ["_tmr_lvid", "_tmr_lvidTS"]) {
    for (const domain of [location.hostname, `.${location.hostname}`]) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}; SameSite=Lax`;
    }
    document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
  }
}
