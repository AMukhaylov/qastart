import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COOKIE_CONSENT_OPEN_EVENT, readCookieChoice, setCookieChoice } from "@/lib/cookie-consent";

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(readCookieChoice() === null);
    const show = () => setVisible(true);
    window.addEventListener(COOKIE_CONSENT_OPEN_EVENT, show);
    return () => window.removeEventListener(COOKIE_CONSENT_OPEN_EVENT, show);
  }, []);

  if (!visible) return null;
  return (
    <aside
      aria-label="Настройки cookies"
      className="fixed bottom-4 left-1/2 z-[80] w-[min(920px,calc(100vw-24px))] -translate-x-1/2 rounded-2xl border border-primary/20 bg-[#eeeaff]/95 p-4 shadow-xl shadow-primary/15 backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-300 sm:bottom-6 sm:w-[min(920px,calc(100vw-48px))] sm:rounded-[20px] sm:px-5 sm:py-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="flex min-w-0 items-start gap-3">
          <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 text-sm leading-5 text-foreground">
            <p>Мы используем cookies для работы сайта, анализа посещаемости и рекламы.</p>
            <Link to="/privacy" className="text-primary underline underline-offset-2">
              Политика конфиденциальности
            </Link>
          </div>
        </div>
        <div className="flex shrink-0 gap-2 pl-8 sm:pl-0">
          <Button
            type="button"
            variant="outline"
            className="flex-1 rounded-xl bg-white sm:flex-none"
            onClick={() => {
              setCookieChoice("necessary");
              setVisible(false);
            }}
          >
            Только необходимые
          </Button>
          <Button
            type="button"
            className="flex-1 rounded-xl sm:flex-none"
            onClick={() => {
              setCookieChoice("all");
              setVisible(false);
            }}
          >
            Принять все
          </Button>
        </div>
      </div>
    </aside>
  );
}
