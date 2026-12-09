import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { AuthProvider } from "@/hooks/use-auth";
import { Toaster } from "@/components/ui/sonner";
import { HolidayGarland } from "@/components/holiday-garland";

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
      { title: "QA Start — тест-драйв профессии за 14 дней вместо долгого и дорогого обучения." },
      {
        name: "description",
        content:
          "Интерактивный курс по тестированию для начинающих: 14 уроков, практика, домашние задания, поддержка наставника и итоговый сертификат.",
      },
      { name: "author", content: "QA школа" },
      { name: "app-version", content: "v0.5.102" },
      {
        property: "og:title",
        content: "QA Start — тест-драйв профессии за 14 дней вместо долгого и дорогого обучения.",
      },
      {
        property: "og:description",
        content:
          "Начни путь в QA: 14 интерактивных уроков с практикой, домашними заданиями и поддержкой наставника.",
      },
      { property: "og:image", content: "https://startqa.ru/og-image.png?v=2" },
      { property: "og:image:secure_url", content: "https://startqa.ru/og-image.png?v=2" },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Логотип QA Start — курс QA с нуля" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://startqa.ru/" },
      { property: "og:site_name", content: "QA Start" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "QA Start — тест-драйв профессии за 14 дней вместо долгого и дорогого обучения.",
      },
      {
        name: "twitter:description",
        content:
          "Начни путь в QA: 14 интерактивных уроков с практикой, домашними заданиями и поддержкой наставника.",
      },
      { name: "twitter:image", content: "https://startqa.ru/og-image.png?v=2" },
      { name: "twitter:image:alt", content: "Логотип QA Start — курс QA с нуля" },
    ],
    links: [
      {
        rel: "icon",
        href: "/favicon.png?v=10",
        type: "image/png",
        sizes: "256x256",
      },
      {
        rel: "shortcut icon",
        href: "/favicon.ico?v=10",
        type: "image/x-icon",
      },
      {
        rel: "apple-touch-icon",
        href: "/apple-touch-icon.png?v=10",
        sizes: "180x180",
      },
      {
        rel: "canonical",
        href: "https://startqa.ru/",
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
  return (
    <AuthProvider>
      <Outlet />
      <Toaster richColors position="top-center" />
    </AuthProvider>
  );
}
