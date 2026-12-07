import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Sparkles,
  BookOpen,
  Code2,
  Bug,
  FileText,
  Briefcase,
  Users,
  PlayCircle,
  ClipboardCheck,
  Database,
  Globe,
  Search,
  Layers,
  Target,
  LogIn,
  Heart,
  Video,
  CheckCircle2,
  GraduationCap,
  Award,
  Sprout,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { getPublicCourseOffer } from "@/server/commerce.functions";
import archieLaptop from "@/assets/archie-laptop.png";
import archiePortrait from "@/assets/archie-study-transparent.png";
import archieTrialImage from "@/assets/archie-trial-cta.png";
import mentorPhoto from "@/assets/mentor-mukhailov.jpg";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

const program = [
  {
    day: "День 1",
    title: "Что такое тестирование",
    icon: BookOpen,
    desc: "Знакомство с профессией QA и базовыми понятиями",
  },
  {
    day: "День 2",
    title: "Как работает IT-команда",
    icon: Users,
    desc: "Роли в команде, взаимодействие участников и место QA",
  },
  {
    day: "День 3",
    title: "Тест-кейсы и чек-листы",
    icon: ClipboardCheck,
    desc: "Учимся описывать проверки понятно",
  },
  {
    day: "День 4",
    title: "Баги и баг-репорты",
    icon: Bug,
    desc: "Дефекты, Severity, Priority и понятный баг-репорт",
  },
  {
    day: "День 5",
    title: "Виды и уровни тестирования",
    icon: Layers,
    desc: "Functional, Smoke, Regression, Integration и UI",
  },
  {
    day: "День 6",
    title: "Техники тест-дизайна",
    icon: Sparkles,
    desc: "Классы эквивалентности, граничные значения",
  },
  {
    day: "День 7",
    title: "Клиент-серверная архитектура",
    icon: Globe,
    desc: "Как устроены приложения изнутри",
  },
  {
    day: "День 8",
    title: "DevTools для тестировщика",
    icon: Search,
    desc: "Elements, Console, Network и разбор запросов",
  },
  {
    day: "День 9",
    title: "API и HTTP",
    icon: Code2,
    desc: "REST, JSON, методы запросов и HTTP status codes",
  },
  {
    day: "День 10",
    title: "Postman",
    icon: PlayCircle,
    desc: "Params, Headers, Body, переменные и практика API",
  },
  {
    day: "День 11",
    title: "SQL и базы данных",
    icon: Database,
    desc: "SELECT, WHERE, ORDER BY, JOIN и проверка данных",
  },
  {
    day: "День 12",
    title: "Методологии разработки",
    icon: Briefcase,
    desc: "Waterfall, Agile, Scrum, Kanban: как устроены и чем отличаются",
  },
  {
    day: "День 13",
    title: "Твой первый день QA",
    icon: FileText,
    desc: "Получаем реальную QA-задачу и тестируем на учебном стенде",
  },
  {
    day: "День 14",
    title: "Итоговый тест",
    icon: Target,
    desc: "Финальная проверка знаний по всему курсу",
  },
];

const benefits = [
  {
    icon: PlayCircle,
    title: "14 уроков",
    desc: "Теория, примеры, схемы и вопросы по ходу урока.",
  },
  { icon: Video, title: "2 встречи", desc: "Разберём вопросы и сложные темы вместе." },
  {
    icon: UserCheck,
    title: "Поддержка наставника",
    desc: "Поможем, если что-то останется непонятным.",
  },
  {
    icon: ClipboardCheck,
    title: "Практическое задание",
    desc: "На 13-й день протестируешь задачу на учебном стенде.",
  },
  {
    icon: Target,
    title: "Итоговый тест",
    desc: "Проверишь знания и получишь сертификат.",
  },
];

function LandingPage() {
  const { user } = useAuth();
  const [offer, setOffer] = useState<Awaited<ReturnType<typeof getPublicCourseOffer>> | null>(null);
  const name = user ? ((user.user_metadata?.full_name as string | undefined) ?? "друг") : null;

  useEffect(() => {
    let active = true;
    void getPublicCourseOffer()
      .then((result) => {
        if (active) setOffer(result);
      })
      .catch(() => {
        if (active) setOffer(null);
      });
    return () => {
      active = false;
    };
  }, []);
  const trialCount = offer?.trialDays.length ?? 2;
  const trialLessonText =
    trialCount === 1
      ? "Первый урок — бесплатно, без оплаты и обязательств."
      : `Первые ${trialCount} ${trialCount <= 4 ? "урока" : "уроков"} — бесплатно, без оплаты и обязательств.`;
  const coursePrice = new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format((offer?.priceKopecks ?? 500000) / 100);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      {/* HERO — welcome to platform */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10" style={{ background: "var(--gradient-accent)" }} />
        <div className="absolute -top-32 -right-32 -z-10 h-[520px] w-[520px] rounded-full bg-primary/10 blur-3xl" />
        <div className="container-page pt-16 pb-20 md:pt-24 md:pb-28 grid lg:grid-cols-[1.1fr_0.9fr] gap-12 items-center">
          <div className="animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
              <Heart className="h-3.5 w-3.5 text-primary" />
              {user ? `Рад видеть тебя, ${name} 👋` : "Интенсивный курс QA Start"}
            </div>
            <h1 className="mt-6 text-4xl md:text-6xl font-extrabold leading-[1.05] tracking-tight">
              <span className="text-gradient-brand">Твой путь в тестирование</span>
              <br />
              начинается здесь
            </h1>
            <p className="mt-6 text-lg md:text-xl text-muted-foreground max-w-xl">
              14 дней интерактивных уроков, домашних заданий, обратной связи наставника и итоговый
              сертификат. Всё, чтобы спокойно познакомиться с QA.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Sprout className="h-4 w-4 text-primary" /> Для новичков
              </span>
              <span className="text-border">•</span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary" /> Без опыта
              </span>
              <span className="text-border">•</span>
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-primary" /> С поддержкой наставника
              </span>
            </div>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              {user ? (
                <Button asChild variant="hero" size="xl">
                  <Link to="/dashboard">
                    <BookOpen className="h-5 w-5" /> Продолжить обучение
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="hero" size="xl">
                  <Link to="/auth">
                    <LogIn className="h-5 w-5" /> Войти в кабинет
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline" size="xl">
                <Link to="/register">
                  <UserCheck className="h-5 w-5 text-primary" /> Записаться бесплатно
                </Link>
              </Button>
            </div>
          </div>

          <div className="relative">
            <div className="absolute inset-0 -z-10 blur-3xl bg-primary/20 rounded-full" />
            <div className="relative aspect-square max-w-[520px] mx-auto">
              <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-br from-primary/5 to-primary/0 border border-border" />
              <img
                src={archieLaptop}
                alt="Арчи за ноутбуком"
                width={520}
                height={520}
                className="relative z-10 w-full h-full object-contain animate-float-slow"
              />

              {/* Floating decorative cards */}
              <div className="absolute top-4 left-2 md:-left-6 z-20 rounded-2xl bg-card border border-border shadow-[var(--shadow-card)] px-4 py-3 flex items-center gap-3 animate-float-slow">
                <div className="h-9 w-9 rounded-xl bg-primary-soft text-primary flex items-center justify-center">
                  <Bug className="h-4 w-4" />
                </div>
                <div className="leading-tight">
                  <div className="text-[11px] text-muted-foreground">Найдено багов</div>
                  <div className="font-display font-bold text-sm">128</div>
                </div>
              </div>

              <div className="absolute top-10 -right-2 md:-right-4 z-20 rounded-2xl bg-card border border-border shadow-[var(--shadow-card)] px-4 py-3 flex items-center gap-3 animate-float-slow [animation-delay:1.5s]">
                <div className="h-9 w-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div className="leading-tight">
                  <div className="text-[11px] text-muted-foreground">Урок 1</div>
                  <div className="font-display font-bold text-sm">Завершён</div>
                </div>
              </div>

              <div className="absolute bottom-6 -left-2 md:-left-8 z-20 rounded-2xl bg-card border border-border shadow-[var(--shadow-card)] px-4 py-3 flex items-center gap-3 animate-float-slow [animation-delay:0.8s]">
                <div className="h-9 w-9 rounded-xl bg-primary-soft text-primary flex items-center justify-center">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="leading-tight">
                  <div className="text-[11px] text-muted-foreground">Прогресс</div>
                  <div className="font-display font-bold text-sm">14 дней</div>
                </div>
              </div>

              <div className="absolute bottom-2 right-2 md:-right-6 z-20 rounded-2xl bg-card border border-border shadow-[var(--shadow-card)] px-4 py-3 flex items-center gap-3 animate-float-slow [animation-delay:2.2s]">
                <div className="h-9 w-9 rounded-xl bg-primary-soft text-primary flex items-center justify-center">
                  <PlayCircle className="h-4 w-4" />
                </div>
                <div className="leading-tight">
                  <div className="text-[11px] text-muted-foreground">Формат</div>
                  <div className="font-display font-bold text-sm">14 уроков</div>
                </div>
              </div>

              {/* Tiny floating dots */}
              <div className="absolute top-1/4 -right-8 h-3 w-3 rounded-full bg-primary/60 animate-float-slow [animation-delay:1s] hidden md:block" />
              <div className="absolute bottom-1/3 -left-10 h-2 w-2 rounded-full bg-primary animate-float-slow [animation-delay:1.8s] hidden md:block" />
            </div>
          </div>
        </div>
      </section>

      {/* BENEFITS — what's inside */}
      <section id="how" className="py-20 md:py-24">
        <div className="container-page">
          <SectionHead
            badge="Что внутри"
            title="Всё для старта в QA"
            subtitle="Понятный путь от первого урока до итоговой проверки знаний."
          />
          <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-5 gap-5">
            {benefits.map((s) => (
              <div
                key={s.title}
                className="flex min-h-[270px] flex-col rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-card)]"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <s.icon className="h-6 w-6" />
                </div>
                <h3 className="mt-5 min-h-12 font-display text-base font-bold leading-snug">
                  {s.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ARCHIE */}
      <section id="archie" className="scroll-mt-20 py-20 md:py-24">
        <div className="container-page">
          <header className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center rounded-full border border-primary/10 bg-primary-soft px-3 py-1 text-xs font-semibold tracking-wide text-primary">
              ИИ-ПОМОЩНИК
            </span>
            <h2 className="mt-5 text-3xl font-extrabold tracking-tight md:text-5xl">«Арчи»</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Твой ИИ-помощник всегда рядом во время обучения
            </p>
          </header>
          <div className="mx-auto mt-7 grid max-w-5xl items-center gap-6 md:mt-8 md:grid-cols-[280px_minmax(0,1fr)] md:gap-8">
            <div className="mx-auto h-[220px] w-[220px] overflow-hidden rounded-3xl md:h-[280px] md:w-[280px]">
              <img
                src={archiePortrait}
                alt="Арчи в академической шапочке"
                width={1254}
                height={1254}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="mx-auto w-full max-w-2xl">
              <p className="text-lg leading-relaxed text-muted-foreground">
                Поможет разобраться в материале, если что-то окажется непонятным. Объяснит сложное
                простыми словами и ответит на вопросы по теме урока.
              </p>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  "Объясняет материал простыми словами",
                  "Отвечает на вопросы по теме урока",
                  "Помогает разобраться, если что-то непонятно",
                  "Доступен прямо во время обучения",
                ].map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2.5 text-base leading-relaxed">
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ROADMAP */}
      <section id="program" className="bg-[var(--gradient-soft)] py-20 md:py-24">
        <div className="container-page">
          <SectionHead
            badge="14 дней"
            title="Твой маршрут обучения"
            subtitle="Каждый день посвящён новой теме: понятная теория, примеры, интерактивные задания и небольшая практика. Двигайся последовательно, и через две недели соберётся полная картина профессии."
          />
          <div className="mt-12 relative">
            {/* roadmap line on lg+ */}
            <div className="hidden lg:block absolute left-0 right-0 top-7 h-px bg-border" />
            <div className="grid sm:grid-cols-2 lg:grid-cols-7 gap-4">
              {program.map((p, i) => (
                <div
                  key={p.day}
                  className="group relative rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] hover:shadow-[var(--shadow-card)] hover:-translate-y-1 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                      <p.icon className="h-5 w-5" />
                    </div>
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                      {p.day}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display font-bold text-sm leading-snug">{p.title}</h3>
                  <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{p.desc}</p>
                  {/* tiny step number */}
                  <div className="absolute -top-2 -left-2 h-6 w-6 rounded-full bg-primary text-primary-foreground text-[11px] font-bold flex items-center justify-center shadow-[var(--shadow-glow)]">
                    {i + 1}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* MENTOR */}
      <section id="mentor" className="py-20 md:py-24">
        <div className="container-page">
          <SectionHead
            badge="Наставник"
            title="О наставнике"
            subtitle="Курс ведёт практикующий инженер, который помогал сотням новичков войти в профессию."
          />
          <div className="mt-12 max-w-3xl mx-auto">
            <div className="rounded-3xl border border-border bg-card p-8 md:p-10 shadow-[var(--shadow-card)] flex flex-col md:flex-row items-center md:items-start gap-8">
              <div className="relative shrink-0">
                <img
                  src={mentorPhoto}
                  alt="Артур Мухайлов — Senior QA Engineer"
                  width={160}
                  height={160}
                  className="h-32 w-32 md:h-40 md:w-40 rounded-3xl object-cover border border-border shadow-[var(--shadow-card)]"
                />
                <div className="absolute -bottom-2 -right-2 h-9 w-9 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-[var(--shadow-glow)]">
                  <GraduationCap className="h-4 w-4" />
                </div>
              </div>
              <div className="flex-1 text-center md:text-left">
                <h3 className="font-display font-extrabold text-2xl md:text-3xl">Артур Мухайлов</h3>
                <p className="mt-2 text-muted-foreground">
                  Senior QA Engineer • 8+ лет в тестировании • Ментор
                </p>
                <div className="mt-5 flex flex-wrap justify-center md:justify-start gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft text-primary px-3 py-1 text-xs font-semibold">
                    <Award className="h-3.5 w-3.5" /> 8+ лет опыта
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft text-primary px-3 py-1 text-xs font-semibold">
                    <Users className="h-3.5 w-3.5" /> Сотни студентов
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft text-primary px-3 py-1 text-xs font-semibold">
                    <ClipboardCheck className="h-3.5 w-3.5" /> Проверка заданий
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FREE TRIAL CTA */}
      <section id="free-trial" className="py-20 md:py-24">
        <div className="container-page">
          <SectionHead
            badge="Бесплатный старт"
            title="Попробуй профессию тестировщика с QA Start"
            subtitle="Тест-драйв профессии за 14 дней, вместо долгого и дорогостоящего обучения. Познакомься с тестированием ПО на практике и пойми, твоё ли это направление, прежде чем инвестировать в полноценное профессиональное обучение."
          />
          <div className="mt-12 max-w-5xl mx-auto">
            <div className="rounded-3xl border border-border bg-card p-6 md:p-8 shadow-[var(--shadow-card)] flex flex-col md:flex-row items-center md:items-start gap-8">
              <img
                src={archieTrialImage}
                alt="Арчи приглашает начать обучение тестированию"
                width={360}
                height={260}
                className="w-full max-w-xs md:w-72 md:mt-2 shrink-0 object-contain"
              />
              <div className="flex-1 text-center md:text-left">
                <p className="text-lg font-bold text-foreground">{trialLessonText}</p>
                <p className="mt-4 text-muted-foreground">
                  Если захочешь продолжить, стоимость полного курса — всего{" "}
                  <strong className="font-bold text-foreground">{coursePrice}</strong>.
                </p>
                <h3 className="mt-6 font-display text-lg font-bold">Что входит в стоимость:</h3>
                <ul className="mt-3 space-y-2 text-left text-muted-foreground">
                  {[
                    "14 интерактивных уроков с практическими заданиями.",
                    "Личная поддержка наставника, практикующего QA-инженера.",
                    "Индивидуальная проверка домашних заданий.",
                    "Две личные онлайн-консультации по 60 минут.",
                    "Дорожная карта дальнейшего развития в профессии.",
                    "Сертификат об успешном прохождении курса.",
                  ].map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
                <Button asChild variant="hero" size="xl" className="mt-7">
                  <Link to={user ? "/dashboard" : "/register"}>
                    {user ? "Продолжить обучение" : "Попробовать бесплатно"}
                  </Link>
                </Button>
                <p className="mt-3 text-sm text-muted-foreground">
                  Начни знакомство с профессией уже сегодня!
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

function SectionHead({
  badge,
  title,
  subtitle,
  align = "center",
}: {
  badge: string;
  title: string;
  subtitle?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={align === "center" ? "text-center max-w-2xl mx-auto" : ""}>
      <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft text-primary px-3 py-1 text-xs font-semibold uppercase tracking-wider">
        {badge}
      </div>
      <h2 className="mt-4 text-3xl md:text-5xl font-extrabold tracking-tight">{title}</h2>
      {subtitle && <p className="mt-4 text-lg text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
