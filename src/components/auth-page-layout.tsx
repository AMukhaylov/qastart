import type { ReactNode } from "react";
import { BookOpenCheck, Check, GraduationCap, UserRoundCheck } from "lucide-react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

const benefits = [
  { icon: BookOpenCheck, text: "14 интерактивных уроков" },
  { icon: UserRoundCheck, text: "Практика и поддержка наставника" },
  { icon: Check, text: "Сертификат после завершения курса" },
];

export function AuthPageLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_18%_35%,rgba(196,181,253,0.28),transparent_48%),linear-gradient(135deg,#faf9ff_0%,#f3f0ff_55%,#fff_100%)]">
      <SiteHeader showPublicNavigation={false} showHomeButton />
      <main className="container-page flex flex-1 items-center py-8 md:py-12">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(420px,1.08fr)] lg:gap-14">
          <section className="px-1 py-2 md:px-4 lg:py-10" aria-labelledby="auth-promo-title">
            <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <GraduationCap className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">
              Индивидуальный курс QA Start
            </p>
            <h1
              id="auth-promo-title"
              className="max-w-xl font-display text-4xl font-extrabold leading-tight tracking-tight text-foreground md:text-5xl"
            >
              Разберись в QA за 14 дней
            </h1>
            <p className="mt-4 max-w-xl text-lg leading-7 text-muted-foreground">
              Изучи основы тестирования и попробуй себя в роли QA-инженера.
            </p>
            <ul className="mt-7 space-y-4">
              {benefits.map(({ icon: Icon, text }) => (
                <li
                  key={text}
                  className="flex items-center gap-3 text-base font-medium text-foreground"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </section>
          <section className="w-full rounded-3xl border border-border/80 bg-card/95 p-6 shadow-xl shadow-primary/5 backdrop-blur-sm sm:p-8 md:p-10">
            {children}
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
