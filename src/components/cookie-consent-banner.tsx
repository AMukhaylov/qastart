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

  if (!ready || !visible || chatOpen) return null;

  const choose = (choice: CookieConsentChoice) => {
    setCookieConsent(choice);
    setVisible(false);
  };

  return (
    <aside
      aria-label="Настройки cookies"
      className="fixed inset-x-3 bottom-24 z-[65] mx-auto flex max-w-[min(860px,calc(100vw-1.5rem))] flex-col gap-3 rounded-2xl border border-primary/15 bg-primary-soft p-3 shadow-[0_12px_40px_-16px_hsl(var(--foreground)/0.28)] sm:bottom-24 sm:left-5 sm:right-5 sm:max-w-none sm:items-stretch sm:gap-3 sm:px-4 sm:py-3 xl:bottom-6 xl:left-1/2 xl:right-auto xl:w-[min(1120px,calc(100vw-3rem))] xl:-translate-x-1/2 xl:flex-row xl:items-center xl:gap-4"
    >
      <Cookie className="hidden size-5 shrink-0 text-primary xl:block" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-xs leading-5 text-foreground sm:text-sm">
        <p>Мы используем cookies для работы сайта, анализа посещаемости и рекламы.</p>
        <Link
          to="/privacy"
          className="text-primary underline underline-offset-2 hover:text-primary/80"
        >
          Политика конфиденциальности
        </Link>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-10 flex-1 rounded-xl border-border bg-white px-3 text-xs sm:flex-none sm:text-sm"
          onClick={() => choose("necessary")}
        >
          Только необходимые
        </Button>
        <Button
          size="sm"
          className="h-10 flex-1 rounded-xl px-3 text-xs sm:flex-none sm:text-sm"
          onClick={() => choose("all")}
        >
          Принять все
        </Button>
      </div>
    </aside>
  );
}
