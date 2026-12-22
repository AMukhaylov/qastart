import {
  Outlet,
  Link,
  createRootRoute,
  HeadContent,
  Scripts,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect } from "react";

import appCss from "../styles.css?url";
import { AuthProvider } from "@/hooks/use-auth";
import { Toaster } from "@/components/ui/sonner";
import { HolidayGarland } from "@/components/holiday-garland";
import { SiteActivityTracker } from "@/components/site-activity-tracker";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { MentorChatWidget } from "@/components/mentor-chat-widget";
import { FreeLessonArchieWidget } from "@/components/free-lesson-archie-widget";
import { VK_PIXEL_ID } from "@/lib/vk-pixel";
import { COOKIE_CONSENT_CHANGE_EVENT, hasOptionalTrackingConsent } from "@/lib/cookie-consent";

function NotFoundComponent() {
  return (
    <div className="min-h-screen bg-transparent">
      <HolidayGarland />
      <div className="flex min-h-[calc(100vh-7rem)] items-center justify-center px-4">
        <div className="max-w-md text-center">
          <h1 className="text-7xl font-bold text-foreground">404</h1>
          <h2 className="mt-4 text-xl font-semibold text-foreground">Страница не найдена</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Такой страницы нет или она была перенесена.
          </p>
          <div className="mt-6">
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              На главную
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "QA Start — онлайн-курс по тестированию ПО с нуля" },
      {
        name: "description",
        content:
          "Онлайн-курс QA Start: основы тестирования ПО, практика, домашние задания и поддержка наставника.",
      },
      { name: "robots", content: "noindex,follow" },
    ],
    links: [
      {
        rel: "icon",
        href: "/favicon.png?v=12",
        type: "image/png",
        sizes: "1280x1280",
      },
      {
        rel: "shortcut icon",
        href: "/favicon.png?v=12",
        type: "image/png",
      },
      {
        rel: "apple-touch-icon",
        href: "/favicon.png?v=12",
        sizes: "1280x1280",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <AuthProvider>
      <SiteActivityTracker />
      <OptionalTrackingScripts />
      <VkPixelPageViews />
      <Outlet />
      {pathname === "/free-lesson" ? <FreeLessonArchieWidget /> : <MentorChatWidget />}
      {pathname !== "/free-lesson" && <CookieConsentBanner />}
      <Toaster richColors position="top-center" />
    </AuthProvider>
  );
}

function VkPixelPageViews() {
  const router = useRouter();

  useEffect(
    () =>
      router.subscribe("onResolved", ({ hrefChanged, toLocation }) => {
        if (!hrefChanged || !hasOptionalTrackingConsent()) return;
        const queue = window._tmr ?? (window._tmr = []);
        queue.push({ id: VK_PIXEL_ID, type: "pageView", url: toLocation.href });
      }),
    [router],
  );

  return null;
}

function OptionalTrackingScripts() {
  useEffect(() => {
    const sync = () => {
      if (hasOptionalTrackingConsent()) {
        if (!document.getElementById("tmr-code")) {
          const queue = window._tmr ?? (window._tmr = []);
          queue.push({ id: VK_PIXEL_ID, type: "pageView", start: Date.now() });
          const script = document.createElement("script");
          script.id = "tmr-code";
          script.async = true;
          script.src = "https://top-fwz1.mail.ru/js/code.js";
          document.head.appendChild(script);
        }
        return;
      }
      document.getElementById("tmr-code")?.remove();
      if (window._tmr) window._tmr.length = 0;
      const domains = [
        "",
        `; domain=${window.location.hostname}`,
        `; domain=.${window.location.hostname}`,
      ];
      for (const cookie of document.cookie.split(";")) {
        const name = cookie.split("=")[0]?.trim();
        if (!name || !/^(_tmr|tmr|topmailru)/i.test(name)) continue;
        for (const domain of domains) {
          document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
        }
      }
    };
    sync();
    window.addEventListener(COOKIE_CONSENT_CHANGE_EVENT, sync);
    return () => window.removeEventListener(COOKIE_CONSENT_CHANGE_EVENT, sync);
  }, []);
  return null;
}
