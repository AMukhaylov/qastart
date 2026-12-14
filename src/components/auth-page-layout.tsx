import type { ReactNode } from "react";
import {
  Award,
  BookOpen,
  ClipboardCheck,
  HeartHandshake,
  MessageCircle,
  Users,
} from "lucide-react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

const benefits = [
  { icon: HeartHandshake, text: "Индивидуальное обучение — без ожидания набора группы" },
  { icon: BookOpen, text: "14 интерактивных уроков с практическими заданиями" },
  { icon: Users, text: "2 индивидуальные консультации с QA-инженером по часу каждая" },
  { icon: ClipboardCheck, text: "9 домашних заданий с персональной проверкой" },
  { icon: MessageCircle, text: "Поддержка наставника и ИИ-помощника Арчи" },
  { icon: Award, text: "Сертификат после успешного завершения курса" },
];

export function AuthPageLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_18%_35%,rgba(196,181,253,0.28),transparent_48%),linear-gradient(135deg,#faf9ff_0%,#f3f0ff_55%,#fff_100%)]">
      <SiteHeader showPublicNavigation={false} showHomeButton />
      <main className="container-page flex flex-1 items-center py-8 md:py-12">
        <div className="mx-auto grid w-full max-w-6xl items-start gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(420px,1.08fr)] lg:gap-14">
          <section className="px-1 py-2 md:px-4 lg:py-8" aria-labelledby="auth-promo-title">
            <h1
              id="auth-promo-title"
              className="font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl"
            >
              Разберись в QA за 14 дней
            </h1>
            <p className="mt-4 max-w-xl text-lg leading-7 text-muted-foreground">
              Изучи основы тестирования и попробуй себя в роли QA-инженера.
            </p>
            <ul className="mt-7 space-y-3">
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
