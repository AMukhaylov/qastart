import { useEffect, useState } from "react";
import { Cookie } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  COOKIE_CONSENT_EVENT,
  COOKIE_SETTINGS_EVENT,
  COOKIE_CONSENT_KEY,
  disableOptionalTracking,
  enableOptionalTracking,
  getCookieConsent,
  setCookieConsent,
  type CookieConsentChoice,
} from "@/lib/cookie-consent";

export function CookieConsentBanner() {
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    setVisible(getCookieConsent() === null);
    setReady(true);

    const openSettings = () => setVisible(true);
    const chatVisibility = (event: Event) => setChatOpen((event as CustomEvent<boolean>).detail);
    const syncOtherTab = (event: StorageEvent) => {
      if (event.key !== COOKIE_CONSENT_KEY) return;
      if (event.newValue === "all") enableOptionalTracking();
      else disableOptionalTracking();
      setVisible(event.newValue !== "all" && event.newValue !== "necessary");
    };
    window.addEventListener(COOKIE_SETTINGS_EVENT, openSettings);
    window.addEventListener("qastart:mentor-chat-visibility", chatVisibility);
    window.addEventListener("storage", syncOtherTab);
    return () => {
      window.removeEventListener(COOKIE_SETTINGS_EVENT, openSettings);
      window.removeEventListener("qastart:mentor-chat-visibility", chatVisibility);
      window.removeEventListener("storage", syncOtherTab);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("qastart:cookie-banner-visibility", {
        detail: ready && visible && !chatOpen,
      }),
    );
  }, [ready, visible, chatOpen]);

  useEffect(() => {
    const updateChoice = (event: Event) => {
      const choice = (event as CustomEvent<CookieConsentChoice>).detail;
      if (choice === "necessary" || choice === "all") setVisible(false);
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, updateChoice);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, updateChoice);
  }, []);

  if (!ready) return null;

  const isActive = visible && !chatOpen;

  const choose = (choice: CookieConsentChoice) => {
    const hadAnalyticsConsent = getCookieConsent() === "all";
    setCookieConsent(choice);
    if (choice === "all" && !hadAnalyticsConsent) {
      window.dispatchEvent(
        new CustomEvent("qastart:site-activity", {
          detail: { actionLabel: "Принять все" },
        }),
      );
    }
    setVisible(false);
  };

  return (
    <aside
      aria-label="Настройки cookies"
      aria-hidden={!isActive}
      inert={!isActive}
      className={`fixed bottom-3 left-3 right-3 z-[65] mx-auto flex w-auto flex-col gap-3 rounded-[20px] border border-primary/25 bg-[#e7e0ff] p-4 shadow-[0_12px_40px_-16px_hsl(var(--foreground)/0.28)] transition-[opacity,transform] duration-300 ease-out sm:bottom-6 sm:left-1/2 sm:right-auto sm:w-[min(400px,calc(100vw-3rem))] sm:-translate-x-1/2 xl:w-[min(900px,calc(100vw-3rem))] xl:flex-row xl:items-center xl:gap-6 ${isActive ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}
    >
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
          <Cookie className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <h2>Использование cookies</h2>
        </div>
        <div className="text-xs leading-5 text-foreground sm:text-sm">
          <p>Мы используем cookies для работы сайта, анализа посещаемости и рекламы.</p>
          <Link
            to="/privacy"
            className="text-primary underline underline-offset-2 hover:text-primary/80"
          >
            Политика конфиденциальности
          </Link>
        </div>
      </div>
      <div className="flex w-full shrink-0 gap-2 xl:w-[300px]">
        <Button
          variant="outline"
          size="sm"
          className="h-10 min-w-0 flex-1 rounded-xl border-border bg-white px-2 text-[11px] sm:px-3 sm:text-xs"
          onClick={() => choose("necessary")}
        >
          Только необходимые
        </Button>
        <Button
          size="sm"
          className="h-10 min-w-0 flex-1 rounded-xl px-2 text-[11px] sm:px-3 sm:text-xs"
          onClick={() => choose("all")}
        >
          Принять все
        </Button>
      </div>
    </aside>
  );
}
