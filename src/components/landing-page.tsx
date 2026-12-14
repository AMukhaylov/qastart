import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import {
  ArrowLeft,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  PlayCircle,
  Video,
  UserCheck,
  ClipboardCheck,
  Target,
  CheckCircle2,
  Heart,
  HeartHandshake,
  Sprout,
  ShieldCheck,
  BookOpen,
  Bug,
  Layers,
  Sparkles,
  Globe,
  Search,
  Code2,
  Database,
  Briefcase,
  FileText,
  Users,
  Award,
  GraduationCap,
} from "lucide-react";
import { FaVk } from "react-icons/fa6";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  validateRegistration,
  type RegistrationErrors,
  type RegistrationValues,
} from "@/lib/registration-validation";
import { getPublicCourseOffer } from "@/server/commerce.functions";
import { registerStudent } from "@/server/self-registration.functions";
import { trackVkGoal } from "@/lib/vk-pixel";
import archiePortrait from "@/assets/archie-study-transparent.webp";
import mentorPhoto from "@/assets/mentor-mukhailov.jpg";

function RegistrationError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-sm text-destructive" role="alert">
      {message}
    </p>
  );
}

const REGISTRATION_BENEFITS = [
  {
    title: "14 интерактивных уроков.",
    description: "Познакомься с профессией тестировщика через теорию и практические задания.",
    image: "/images/register-benefits/lessons.webp",
    alt: "Арчи проходит уроки курса и следит за прогрессом",
  },
  {
    title: "Наставник всегда рядом.",
    description: "Получай поддержку практикующего QA-инженера на протяжении обучения.",
    image: "/images/register-benefits/mentor.webp",
    alt: "Арчи общается с наставником по видеосвязи",
  },
  {
    title: "Персональная проверка заданий.",
    description:
      "Я лично проверю твои работы, объясню ошибки и помогу разобраться в сложных моментах.",
    image: "/images/register-benefits/homework-review.webp",
    alt: "Наставник разбирает с Арчи проверенное задание",
  },
  {
    title: "Две индивидуальные консультации.",
    description: "Две личные онлайн-встречи по 60 минут, посвящённые твоим вопросам и развитию.",
    image: "/images/register-benefits/consultations.webp",
    alt: "Арчи участвует в онлайн-консультациях и планирует время встречи",
  },
  {
    title: "Твой ИИ-помощник Арчи.",
    description: "Поможет разобраться в теории и сложных терминах во время изучения уроков.",
    image: "/images/register-benefits/archie-assistant.webp",
    alt: "Арчи помогает ученику в диалоге во время обучения",
  },
  {
    title: "Практические тренажёры.",
    description: "Пробуй инструменты тестировщика и закрепляй знания на практике.",
    image: "/images/register-benefits/practice-lab.webp",
    alt: "Арчи исследует интерфейс и находит ошибки в учебной лаборатории",
  },
  {
    title: "Сертификат об обучении.",
    description: "Получи сертификат после успешного прохождения курса.",
    image: "/images/register-benefits/certificate.webp",
    alt: "Арчи отмечает успешное выполнение заданий и получение сертификата",
  },
  {
    title: "Твоя дорожная карта в IT.",
    description: "Узнай, что изучать дальше и как продолжить развитие в профессии тестировщика.",
    image: "/images/register-benefits/roadmap.webp",
    alt: "Арчи строит карьерный маршрут к цели в QA",
  },
];

const COURSE_PROGRAM = [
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

export function PublicLandingPage({
  redirectAuthenticated = true,
}: { redirectAuthenticated?: boolean } = {}) {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [offer, setOffer] = useState<Awaited<ReturnType<typeof getPublicCourseOffer>> | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<{ login: string; password: string } | null>(null);
  const [activeBenefit, setActiveBenefit] = useState(0);
  const swipeStart = useRef<{ pointerId: number; x: number } | null>(null);

  useEffect(() => {
    if (redirectAuthenticated && !authLoading && user)
      void navigate({ to: "/dashboard", replace: true });
  }, [authLoading, navigate, redirectAuthenticated, user]);

  function handleCarouselPointerDown(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("[data-slide-dot]")) return;
    swipeStart.current = { pointerId: event.pointerId, x: event.clientX };
    const captureTarget = event.target instanceof HTMLElement ? event.target : event.currentTarget;
    captureTarget.setPointerCapture(event.pointerId);
  }

  function handleCarouselPointerUp(event: PointerEvent<HTMLElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || start.pointerId !== event.pointerId) return;

    const distance = event.clientX - start.x;
    if (Math.abs(distance) < 48) return;

    setActiveBenefit(
      (current) =>
        (current + (distance < 0 ? 1 : REGISTRATION_BENEFITS.length - 1)) %
        REGISTRATION_BENEFITS.length,
    );
  }

  function handleCarouselPointerCancel(event: PointerEvent<HTMLElement>) {
    if (swipeStart.current?.pointerId === event.pointerId) swipeStart.current = null;
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveBenefit((current) => (current + 1) % REGISTRATION_BENEFITS.length);
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [activeBenefit]);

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

  function updateField<K extends keyof RegistrationValues>(key: K) {
    setErrors((current) => ({ ...current, [key]: undefined }));
    setSubmitError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    if (authLoading || user) {
      setSubmitError("У тебя уже есть аккаунт. Войди в него, чтобы продолжить обучение.");
      return;
    }

    const values: RegistrationValues = {
      firstName,
      lastName,
      email,
      password,
      passwordConfirmation,
      consent,
    };
    const validationErrors = validateRegistration(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setBusy(true);
    try {
      const result = await registerStudent({
        data: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim().toLowerCase(),
          password,
          passwordConfirmation,
          consent: true,
        },
      });
      trackVkGoal("registration_complete");
      const { error } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      if (error) {
        setCredentials({ login: result.login, password });
        setSubmitError(
          "Аккаунт создан, но автоматический вход не сработал. Сохрани данные и войди вручную.",
        );
        return;
      }
      try {
        sessionStorage.setItem(
          "qastart.registration-credentials",
          JSON.stringify({
            login: result.login,
            password,
            email: email.trim().toLowerCase(),
            createdAt: Date.now(),
          }),
        );
      } catch {
        setCredentials({ login: result.login, password });
        setSubmitError(
          "Аккаунт создан, ты уже вошёл. Браузер не открыл окно с данными автоматически — сохрани их на этой странице.",
        );
        return;
      }
      await navigate({ to: "/dashboard", replace: true });
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Не удалось создать аккаунт. Попробуй ещё раз.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyCredentials() {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(
        `Логин: ${credentials.login}\nПароль: ${credentials.password}`,
      );
      toast.success("Логин и пароль скопированы");
    } catch {
      toast.error("Не удалось скопировать. Выдели и сохрани данные вручную.");
    }
  }

  const trialCount = offer?.trialDays.length ?? 1;
  const trialLessonPrefix =
    trialCount === 1
      ? "Первый урок"
      : `Первые ${trialCount} ${trialCount <= 4 ? "урока" : "уроков"}`;
  const price = new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format((offer?.priceKopecks ?? 500000) / 100);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader showLoginButton />
      <main className="flex-1">
        <section className="pt-6 pb-10 md:pt-8 md:pb-14">
          <div className="container-page grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
            <div className="py-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
                <Heart className="h-3.5 w-3.5 text-primary" />
                Индивидуальный интенсив QA Start
              </div>
              <h1 className="mt-6 max-w-2xl font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-foreground md:text-6xl">
                <span className="text-gradient-brand">Твой путь в тестирование</span>
                <br />
                начинается здесь
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground md:text-xl">
                Индивидуальный 14-дневный интенсив: интерактивные уроки, домашние задания с
                персональной обратной связью наставника и итоговый сертификат. Всё, чтобы спокойно
                познакомиться с QA.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Sprout className="h-4 w-4 text-primary" /> Для новичков
                </span>
                <span className="text-border" aria-hidden="true">
                  •
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-primary" /> Без опыта
                </span>
                <span className="text-border" aria-hidden="true">
                  •
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-primary" /> С поддержкой наставника
                </span>
              </div>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button asChild size="xl" variant="hero">
                  <a href="#registration-form">
                    Попробовать бесплатно <ArrowLeft className="h-5 w-5 rotate-[-90deg]" />
                  </a>
                </Button>
                <Button
                  asChild
                  size="xl"
                  variant="outline"
                  className="border-[#0077ff]/30 text-[#0077ff] hover:bg-[#0077ff]/5 hover:text-[#0066dd]"
                >
                  <a href="https://vk.ru/qa_school" target="_blank" rel="noopener noreferrer">
                    <FaVk className="h-5 w-5" /> Написать в VK
                  </a>
                </Button>
              </div>
            </div>
            <div className="rounded-[2rem] border border-primary/10 bg-white/90 p-4 shadow-xl shadow-primary/10 sm:p-6">
              <div
                className="touch-pan-y select-none"
                aria-roledescription="карусель"
                onPointerDown={handleCarouselPointerDown}
                onPointerUp={handleCarouselPointerUp}
                onPointerCancel={handleCarouselPointerCancel}
              >
                <button
                  type="button"
                  className="block w-full cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  aria-label={`Следующий слайд: ${REGISTRATION_BENEFITS[(activeBenefit + 1) % REGISTRATION_BENEFITS.length].title}`}
                  onClick={() =>
                    setActiveBenefit((current) => (current + 1) % REGISTRATION_BENEFITS.length)
                  }
                >
                  <img
                    src={REGISTRATION_BENEFITS[activeBenefit].image}
                    alt={REGISTRATION_BENEFITS[activeBenefit].alt}
                    className="h-56 w-full object-contain sm:h-64"
                    draggable={false}
                  />
                </button>
                <h2 className="mt-3 font-display text-xl font-bold sm:text-2xl">
                  {REGISTRATION_BENEFITS[activeBenefit].title}
                </h2>
                <p className="mt-2 min-h-12 text-muted-foreground">
                  {REGISTRATION_BENEFITS[activeBenefit].description}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-center">
                <div
                  className="flex items-center gap-2"
                  role="group"
                  aria-label={`Слайд ${activeBenefit + 1} из ${REGISTRATION_BENEFITS.length}`}
                >
                  {REGISTRATION_BENEFITS.map((benefit, index) => (
                    <button
                      type="button"
                      key={benefit.title}
                      data-slide-dot
                      className={`rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${index === activeBenefit ? "h-4 w-4 bg-primary" : "h-2.5 w-2.5 bg-primary/20 hover:bg-primary/45"}`}
                      aria-label={`Показать слайд ${index + 1}: ${benefit.title}`}
                      aria-current={index === activeBenefit ? "step" : undefined}
                      onClick={() => setActiveBenefit(index)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
        <section id="how" className="scroll-mt-20 py-16 md:py-20">
          <div className="container-page">
            <SectionHeading
              badge="Что внутри"
              title="Всё для старта в QA"
              subtitle="Понятный путь от первого урока до итоговой проверки знаний."
            />
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {[
                {
                  icon: HeartHandshake,
                  title: "Индивидуальный курс",
                  desc: "Начинай обучение в удобное время, без ожидания набора группы.",
                },
                {
                  icon: PlayCircle,
                  title: "14 уроков",
                  desc: "Теория, примеры, схемы и вопросы по ходу урока.",
                },
                {
                  icon: Video,
                  title: "2 встречи",
                  desc: "Разберём вопросы и сложные темы вместе.",
                },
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
              ].map((item) => (
                <article
                  key={item.title}
                  className="min-h-56 rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <item.icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="archie" className="scroll-mt-20 py-20 md:py-24">
          <div className="container-page">
            <header className="mx-auto max-w-3xl text-center">
              <span className="inline-flex items-center rounded-full border border-primary/10 bg-primary-soft px-3 py-1 text-xs font-semibold tracking-wide text-primary">
                ИИ-ПОМОЩНИК
              </span>
              <h2 className="mt-5 text-3xl font-extrabold tracking-tight md:text-5xl">«Арчи»</h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Твой ИИ-помощник всегда рядом во время обучения.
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
                    <li
                      key={benefit}
                      className="flex items-start gap-2.5 text-base leading-relaxed"
                    >
                      <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
        <section id="program" className="scroll-mt-20 bg-[var(--gradient-soft)] py-20 md:py-24">
          <div className="container-page">
            <div className="mx-auto max-w-2xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
                14 дней
              </div>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight md:text-5xl">
                Твой маршрут обучения
              </h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Каждый день посвящён новой теме: понятная теория, примеры, интерактивные задания и
                небольшая практика. Двигайся последовательно, и через две недели соберётся полная
                картина профессии.
              </p>
            </div>
            <div className="relative mt-12">
              <div className="absolute left-0 right-0 top-7 hidden h-px bg-border lg:block" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-7">
                {COURSE_PROGRAM.map((item, index) => (
                  <div
                    key={item.day}
                    className="group relative rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-card)]"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                        <item.icon className="h-5 w-5" />
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {item.day}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-sm font-bold leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {item.desc}
                    </p>
                    <div className="absolute -left-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground shadow-[var(--shadow-glow)]">
                      {index + 1}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section id="mentor" className="scroll-mt-20 py-20 md:py-24">
          <div className="container-page">
            <div className="mx-auto max-w-2xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
                Наставник
              </div>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight md:text-5xl">
                О наставнике
              </h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Курс ведёт практикующий инженер, который помогал сотням новичков войти в профессию.
              </p>
            </div>
            <div className="mx-auto mt-12 max-w-5xl">
              <div className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-card)] md:p-10">
                <div className="flex flex-col items-center gap-8 border-b border-border pb-8 md:flex-row md:items-start">
                  <div className="relative shrink-0">
                    <img
                      src={mentorPhoto}
                      alt="Артур Мухайлов — Senior QA Engineer"
                      width={160}
                      height={160}
                      loading="lazy"
                      className="h-32 w-32 rounded-3xl border border-border object-cover shadow-[var(--shadow-card)] md:h-40 md:w-40"
                    />
                    <div className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[var(--shadow-glow)]">
                      <GraduationCap className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="flex-1 text-center md:text-left">
                    <h3 className="font-display text-2xl font-extrabold md:text-3xl">
                      Артур Мухайлов
                    </h3>
                    <p className="mt-2 text-muted-foreground">
                      Ведущий инженер по тестированию ПО в Банке 131 • В QA с 2018 года
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
                        <Award className="h-3.5 w-3.5" /> 8+ лет в IT
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
                        <Users className="h-3.5 w-3.5" /> 2 000+ студентов
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
                        <ClipboardCheck className="h-3.5 w-3.5" /> 6+ лет наставничества
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
                  <article>
                    <h3 className="font-display text-xl font-bold md:text-2xl">
                      Опыт в тестировании
                    </h3>
                    <p className="mt-2 leading-relaxed text-muted-foreground">
                      Работаю с веб- и мобильными приложениями, API, базами данных, интеграциями и
                      банковскими системами. Занимаюсь ручным и автоматизированным тестированием,
                      развиваю QA-процессы в команде.
                    </p>
                    <ol className="mt-6 space-y-5 border-l border-primary/20 pl-5">
                      <li className="relative">
                        <span className="absolute -left-[1.57rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                        <p className="font-semibold">Банк 131</p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          Ведущий QA-инженер. Отвечаю за качество дистанционного банковского
                          обслуживания, тестирую веб- и мобильные приложения, интеграции и бэкенд.
                        </p>
                      </li>
                      <li className="relative">
                        <span className="absolute -left-[1.57rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary/70" />
                        <p className="font-semibold">Ак Барс Диджитал</p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          Тестировал бэкенд банковских сервисов.
                        </p>
                      </li>
                      <li className="relative">
                        <span className="absolute -left-[1.57rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary/60" />
                        <p className="font-semibold">ЭР-Телеком</p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          Почти два года работал с BSS-системами компании.
                        </p>
                      </li>
                      <li className="relative">
                        <span className="absolute -left-[1.57rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary/50" />
                        <p className="font-semibold">РТ МИС</p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          Тестировал медицинскую информационную систему ПРОМЕД для врачей.
                        </p>
                      </li>
                      <li className="relative">
                        <span className="absolute -left-[1.57rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary/40" />
                        <p className="font-semibold">Яндекс</p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          Начал путь в тестировании как асессор-тестировщик: проверял Яндекс.Диск,
                          Яндекс.Еду и Яндекс.Такси.
                        </p>
                      </li>
                    </ol>
                  </article>

                  <div className="space-y-8">
                    <article>
                      <h3 className="font-display text-xl font-bold md:text-2xl">
                        Преподавание и наставничество
                      </h3>
                      <p className="mt-3 leading-relaxed text-muted-foreground">
                        Уже более 6 лет помогаю начинающим QA: проверяю работы, провожу
                        консультации, разбираю сложные темы, сопровождаю дипломные проекты и готовлю
                        студентов к собеседованиям. Больше всего этого опыта получил в Skypro. За
                        годы преподавания обучал студентов и проверял работы более чем у 2 000
                        человек.
                      </p>
                      <ul className="mt-5 space-y-3 text-sm leading-relaxed">
                        <li>
                          Начинал преподавать в{" "}
                          <a
                            className="font-semibold text-primary underline-offset-4 hover:underline"
                            href="https://vk.ru/zapiskisedogotestera"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            «Школе седого тестировщика»
                          </a>
                          .
                        </li>
                        <li>
                          Преподавал на курсе QA Engineer. Basic в{" "}
                          <a
                            className="font-semibold text-primary underline-offset-4 hover:underline"
                            href="https://otus.ru/instructors/1421"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            OTUS
                          </a>
                          .
                        </li>
                        <li>
                          Прошёл отдельное обучение преподавательским навыкам в{" "}
                          <a
                            className="font-semibold text-primary underline-offset-4 hover:underline"
                            href="https://disk.yandex.ru/d/CB3fH23oP-w7Jw"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            OTUS
                          </a>
                          .
                        </li>
                      </ul>
                    </article>

                    <article className="border-t border-border pt-8">
                      <h3 className="font-display text-xl font-bold md:text-2xl">
                        Почему QA Start?
                      </h3>
                      <p className="mt-3 leading-relaxed text-muted-foreground">
                        Я сам сменил направление примерно в 28 лет и понимаю сомнения тех, кто
                        только присматривается к IT. Поэтому создал 14-дневный интенсив, который
                        простым языком знакомит с профессией и помогает понять, хочется ли
                        развиваться в тестировании дальше.
                      </p>
                      <p className="mt-3 leading-relaxed text-muted-foreground">
                        В школе будут появляться новые программы для тех, кто решит продолжить путь
                        в QA.
                      </p>
                    </article>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section id="register" className="scroll-mt-20 py-12 md:py-16">
          <div className="container-page">
            <p className="mb-3 text-center">
              <span className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
                Попробовать бесплатно
              </span>
            </p>
            <div className="mx-auto max-w-4xl rounded-[2rem] bg-gradient-to-br from-primary via-primary to-[#3925dc] p-5 text-primary-foreground shadow-xl shadow-primary/20 sm:p-8">
              <h2 className="mx-auto mt-3 max-w-3xl text-center font-display text-3xl font-extrabold sm:text-4xl">
                «Большие перемены начинаются с маленьких шагов!»
              </h2>
              <div
                id="registration-form"
                className="mx-auto mt-8 max-w-4xl scroll-mt-36 rounded-[1.5rem] border-2 border-primary/40 bg-white p-5 text-foreground shadow-lg shadow-slate-950/10 sm:p-8"
              >
                <h2 className="mb-2 text-center font-display text-2xl font-bold leading-tight tracking-tight">
                  {credentials ? "Ты в QA Start!" : "Форма регистрации"}
                </h2>
                <p className="mt-1 text-center font-sans text-base leading-6 text-muted-foreground">
                  {credentials
                    ? "Аккаунт создан, ты уже вошёл. Сохрани логин и пароль — они понадобятся для следующих входов."
                    : "Создай аккаунт, познакомься с платформой и пройди первый урок "}
                  {!credentials && <strong className="font-bold text-foreground">БЕСПЛАТНО</strong>}
                  {!credentials && "."}
                </p>
                {!credentials && (
                  <p className="mt-1 text-center font-sans text-base leading-6 text-muted-foreground">
                    Если захочешь продолжить обучение, полный курс со всеми описанными
                    преимуществами обойдётся в {price}.
                  </p>
                )}
                {credentials ? (
                  <div className="mt-6 space-y-4 rounded-2xl bg-primary/[0.04] p-5">
                    <p className="text-sm leading-6 text-muted-foreground">
                      Письмо для подтверждения регистрации не отправляется. Email привязан для
                      восстановления пароля.
                    </p>
                    <div>
                      <p className="text-sm text-muted-foreground">Логин</p>
                      <p className="mt-1 break-all font-mono text-lg font-semibold">
                        {credentials.login}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Email для восстановления</p>
                      <p className="mt-1 break-all text-sm font-medium">{email}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Пароль</p>
                      <p className="mt-1 break-all font-mono text-lg font-semibold">
                        {credentials.password}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={() => void copyCredentials()}
                    >
                      <Copy className="h-4 w-4" /> Скопировать логин и пароль
                    </Button>
                    <p className="text-sm leading-6 text-muted-foreground">
                      {trialLessonPrefix} БЕСПЛАТНО. Если захочешь продолжить, стоимость полного
                      курса — {price}; продолжение подключит наставник. Для восстановления пароля
                      используй указанный email или напиши наставнику.
                    </p>
                    <Button
                      className="w-full"
                      size="lg"
                      onClick={() => void navigate({ to: "/dashboard" })}
                    >
                      Открыть бесплатные уроки
                    </Button>
                  </div>
                ) : (
                  <>
                    <form
                      onSubmit={submit}
                      noValidate
                      className="mt-6 grid gap-x-5 gap-y-4 text-foreground sm:grid-cols-2"
                    >
                      <div className="space-y-2">
                        <Label htmlFor="first">Имя</Label>
                        <Input
                          id="first"
                          autoComplete="given-name"
                          maxLength={60}
                          required
                          className="h-11 rounded-xl border-slate-200 bg-white text-slate-950 placeholder:text-slate-400 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
                          aria-invalid={Boolean(errors.firstName)}
                          aria-describedby={errors.firstName ? "first-error" : undefined}
                          value={firstName}
                          onChange={(event) => {
                            setFirstName(event.target.value);
                            updateField("firstName");
                          }}
                        />
                        {errors.firstName && (
                          <p id="first-error" className="text-sm text-destructive" role="alert">
                            {errors.firstName}
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="last">Фамилия</Label>
                        <Input
                          id="last"
                          autoComplete="family-name"
                          maxLength={60}
                          required
                          className="h-11 rounded-xl border-slate-200 bg-white text-slate-950 placeholder:text-slate-400 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
                          aria-invalid={Boolean(errors.lastName)}
                          aria-describedby={errors.lastName ? "last-error" : undefined}
                          value={lastName}
                          onChange={(event) => {
                            setLastName(event.target.value);
                            updateField("lastName");
                          }}
                        />
                        {errors.lastName && (
                          <p id="last-error" className="text-sm text-destructive" role="alert">
                            {errors.lastName}
                          </p>
                        )}
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <Label htmlFor="email">Электронная почта</Label>
                        <Input
                          id="email"
                          type="email"
                          autoComplete="email"
                          inputMode="email"
                          autoCapitalize="none"
                          maxLength={254}
                          required
                          className="h-11 rounded-xl border-slate-200 bg-white text-slate-950 placeholder:text-slate-400 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
                          aria-invalid={Boolean(errors.email)}
                          aria-describedby={errors.email ? "email-error" : undefined}
                          title="Email нужен только для восстановления пароля. Подтверждать его не нужно."
                          value={email}
                          onChange={(event) => {
                            setEmail(event.target.value);
                            updateField("email");
                          }}
                        />
                        {errors.email && (
                          <p id="email-error" className="text-sm text-destructive" role="alert">
                            {errors.email}
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="password">Пароль</Label>
                        <div className="relative">
                          <Input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            maxLength={72}
                            required
                            className="h-11 rounded-xl border-slate-200 bg-white pr-12 text-slate-950 placeholder:text-slate-400 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
                            aria-invalid={Boolean(errors.password)}
                            aria-describedby={errors.password ? "password-error" : undefined}
                            value={password}
                            onChange={(event) => {
                              setPassword(event.target.value);
                              updateField("password");
                              updateField("passwordConfirmation");
                            }}
                          />
                          <button
                            type="button"
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-900"
                            aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                            onClick={() => setShowPassword((visible) => !visible)}
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        {errors.password && (
                          <p id="password-error" className="text-sm text-destructive" role="alert">
                            {errors.password}
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="password-confirmation">Повтори пароль</Label>
                        <div className="relative">
                          <Input
                            id="password-confirmation"
                            type={showPasswordConfirmation ? "text" : "password"}
                            autoComplete="new-password"
                            maxLength={72}
                            required
                            className="h-11 rounded-xl border-slate-200 bg-white pr-12 text-slate-950 placeholder:text-slate-400 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
                            aria-invalid={Boolean(errors.passwordConfirmation)}
                            aria-describedby={
                              errors.passwordConfirmation
                                ? "password-confirmation-error"
                                : undefined
                            }
                            value={passwordConfirmation}
                            onChange={(event) => {
                              setPasswordConfirmation(event.target.value);
                              updateField("passwordConfirmation");
                            }}
                          />
                          <button
                            type="button"
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-900"
                            aria-label={
                              showPasswordConfirmation ? "Скрыть пароль" : "Показать пароль"
                            }
                            onClick={() => setShowPasswordConfirmation((visible) => !visible)}
                          >
                            {showPasswordConfirmation ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        {errors.passwordConfirmation && (
                          <p
                            id="password-confirmation-error"
                            className="text-sm text-destructive"
                            role="alert"
                          >
                            {errors.passwordConfirmation}
                          </p>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 font-sans text-sm leading-6 text-slate-900 sm:text-base">
                          <input
                            className="mt-1"
                            type="checkbox"
                            checked={consent}
                            aria-invalid={Boolean(errors.consent)}
                            aria-describedby={errors.consent ? "consent-error" : undefined}
                            onChange={(event) => {
                              setConsent(event.target.checked);
                              updateField("consent");
                            }}
                          />
                          <span>
                            Соглашаюсь на обработку персональных данных по{" "}
                            <Link className="text-primary underline" to="/privacy">
                              политике конфиденциальности
                            </Link>
                            .
                          </span>
                        </label>
                        {errors.consent && (
                          <p
                            id="consent-error"
                            className="mt-2 text-sm text-destructive"
                            role="alert"
                          >
                            {errors.consent}
                          </p>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <RegistrationError message={submitError} />
                      </div>
                      <Button
                        className={`w-full rounded-xl font-sans text-base transition-transform sm:col-span-2 ${user || authLoading ? "bg-muted text-muted-foreground shadow-none hover:bg-muted" : "shadow-lg shadow-primary/20 hover:-translate-y-0.5"}`}
                        size="lg"
                        disabled={busy || authLoading || Boolean(user)}
                      >
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                        {busy
                          ? "Создаём аккаунт…"
                          : authLoading
                            ? "Проверяем аккаунт…"
                            : user
                              ? "У тебя уже есть аккаунт"
                              : "Зарегистрироваться"}
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function SectionHeading({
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
    <header className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <span className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
        {badge}
      </span>
      <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-foreground md:text-5xl">
        {title}
      </h2>
      {subtitle && <p className="mt-4 text-lg text-muted-foreground">{subtitle}</p>}
    </header>
  );
}
