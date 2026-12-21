import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Bug,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Database,
  Globe,
  HeartHandshake,
  Layers,
  PlayCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  Video,
} from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { getPublicCourseOffer } from "@/server/commerce.functions";
import archieTrialCta from "@/assets/archie-trial-cta.png";
import mentorPhoto from "@/assets/mentor-mukhailov.jpg";

const benefits = [
  {
    icon: HeartHandshake,
    title: "Индивидуальный курс",
    text: "Начинай обучение в удобное время, без ожидания набора группы.",
  },
  { icon: PlayCircle, title: "14 уроков", text: "Теория, примеры, схемы и вопросы по ходу урока." },
  { icon: Video, title: "2 консультации", text: "Разберём вопросы и сложные темы вместе." },
  {
    icon: ClipboardCheck,
    title: "9 домашних заданий",
    text: "Практика на реальных примерах с обратной связью.",
  },
  {
    icon: UserRound,
    title: "Поддержка наставника",
    text: "Поможем, если что-то останется непонятным.",
  },
  { icon: Target, title: "Итоговый тест", text: "Проверишь знания и получишь сертификат." },
];

const lessons = [
  ["Что такое тестирование", "Знакомство с профессией QA и базовыми понятиями", BookOpen],
  ["Как работает IT-команда", "Роли в команде, взаимодействие участников и место QA", UserRound],
  ["Тест-кейсы и чек-листы", "Учимся описывать проверки понятно", ClipboardCheck],
  ["Баги и баг-репорты", "Дефекты, Severity, Priority и понятный баг-репорт", Bug],
  ["Виды и уровни тестирования", "Functional, Smoke, Regression, Integration и UI", Layers],
  ["Техники тест-дизайна", "Классы эквивалентности, граничные значения", Sparkles],
  ["Клиент-серверная архитектура", "Как устроены приложения изнутри", Globe],
  ["DevTools для тестировщика", "Elements, Console, Network и разбор запросов", Search],
  ["API и HTTP", "REST, JSON, методы запросов и HTTP status codes", Code2],
  ["Postman", "Params, Headers, Body, переменные и практика API", PlayCircle],
  ["SQL и базы данных", "SELECT, WHERE, ORDER BY, JOIN и проверка данных", Database],
  ["Методологии разработки", "Waterfall, Agile, Scrum, Kanban и роль QA", Briefcase],
  ["Твой первый день QA", "Получаем реальную QA-задачу и тестируем на стенде", ClipboardCheck],
  ["Итоговый тест", "Финальная проверка знаний по всему курсу", Target],
] as const;

const reviews = [
  {
    name: "Наталья Е.",
    avatar: "lavender-bob.png",
    text: "До курса вообще не понимала, чем занимается тестировщик. Понравилось, что всё объясняется простым языком, а после теории сразу идёт практика. Теперь понимаю, в каком направлении хочу развиваться.",
  },
  {
    name: "Илья А.",
    avatar: "blue-short.png",
    text: "Давно хотел попробовать себя в IT, но не знал, с чего начать. Особенно понравилась работа с Postman и SQL. За две недели получил хорошее представление о профессии.",
  },
  {
    name: "Сергей К.",
    avatar: "cyan-bob.png",
    text: "Понравилось, что наставник действительно проверяет домашние задания и объясняет ошибки. Отдельный плюс за Арчи, удобно, когда можно задать вопрос прямо во время урока.",
  },
];

const questions = [
  [
    "Подойдёт ли курс, если у меня нет опыта?",
    "Да. Курс начинается с базовых понятий и рассчитан на тех, кто только знакомится с тестированием.",
  ],
  [
    "Когда я могу начать обучение?",
    "Первый урок доступен после регистрации, начать можно в удобное время.",
  ],
  [
    "Сколько времени нужно уделять обучению?",
    "Материалы проходятся в своём темпе. На каждый день предусмотрен отдельный урок и практика.",
  ],
  ["Нужно ли оплачивать первый урок?", "Нет, первый урок доступен бесплатно."],
  [
    "Что входит в полный курс?",
    "14 уроков, 9 домашних заданий, 2 индивидуальные консультации, поддержка наставника и Арчи, итоговый тест и сертификат.",
  ],
  ["На какой срок предоставляется доступ?", "Доступ к материалам курса сохраняется бессрочно."],
];

type Offer = Awaited<ReturnType<typeof getPublicCourseOffer>>;

export function HomeExperimentPage() {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    void getPublicCourseOffer()
      .then((result) => {
        if (active) setOffer(result);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const formatPrice = (kopecks: number) =>
    new Intl.NumberFormat("ru-RU", {
      style: "currency",
      currency: "RUB",
      maximumFractionDigits: 0,
    }).format(kopecks / 100);
  const price = offer?.priceKopecks ?? 500000;
  const promotion = offer?.promotion as {
    code?: string;
    totalKopecks?: number;
    discountKopecks?: number;
    expiresAt?: string | null;
  } | null;
  const promotionExpiry = promotion?.expiresAt
    ? new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeZone: "Europe/Moscow" }).format(
        new Date(promotion.expiresAt),
      )
    : null;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader showPublicNavigation={false} showLoginButton />
      <nav
        aria-label="Навигация по странице"
        className="hidden border-b border-border/50 bg-background/80 md:block"
      >
        <div className="container-page flex h-10 items-center justify-center gap-8 text-xs font-medium text-muted-foreground">
          <a href="#home-inside" className="hover:text-primary">
            Что внутри
          </a>
          <a href="#home-practice" className="hover:text-primary">
            Практика
          </a>
          <a href="#home-path" className="hover:text-primary">
            Маршрут обучения
          </a>
          <a href="#home-reviews" className="hover:text-primary">
            Отзывы
          </a>
          <a href="#home-price" className="hover:text-primary">
            Стоимость
          </a>
        </div>
      </nav>
      <main className="flex-1">
        <section className="relative overflow-hidden bg-[var(--gradient-soft)] py-14 md:py-20">
          <img
            src="/images/holiday-garland-transparent.webp"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-20 w-full object-cover object-top"
          />
          {promotion && (
            <div className="container-page mb-5">
              <a
                href="#home-price"
                className="inline-flex rounded-full border border-primary/20 bg-white/80 px-4 py-2 text-sm font-semibold text-primary shadow-sm"
              >
                🎁 Скидка {formatPrice(promotion.discountKopecks ?? 0)} · {promotion.code}
                {promotionExpiry ? ` · до ${promotionExpiry}` : ""}
              </a>
            </div>
          )}
          <div className="container-page grid items-center gap-10 lg:grid-cols-2">
            <div>
              <span className="inline-flex rounded-full border border-border bg-white px-3 py-1 text-xs font-semibold text-muted-foreground shadow-sm">
                QA Start · индивидуальный интенсив
              </span>
              <h1 className="mt-5 max-w-2xl font-display text-4xl font-extrabold leading-tight tracking-tight md:text-6xl">
                <span className="text-gradient-brand">Твой путь в тестирование</span> начинается
                здесь
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
                Познакомься с профессией QA-инженера за 14 дней. Пройди первый урок бесплатно и
                реши, подходит ли тебе тестирование.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild size="xl" variant="hero">
                  <a href="/#registration-form">
                    Начать бесплатный урок <ArrowRight className="h-5 w-5" />
                  </a>
                </Button>
                <Button
                  asChild
                  size="xl"
                  variant="outline"
                  className="border-[#0077ff]/30 text-[#0077ff]"
                >
                  <a href="https://vk.ru/qa_school" target="_blank" rel="noreferrer">
                    Написать в VK
                  </a>
                </Button>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                <ShieldCheck className="mr-1 inline h-4 w-4 text-primary" /> Без оплаты и
                обязательств
              </p>
            </div>
            <div className="rounded-3xl border border-primary/10 bg-white p-5 shadow-xl shadow-primary/10 sm:p-8">
              <img
                src="/images/register-benefits/lessons.webp"
                alt="Арчи знакомит с интерактивными уроками QA Start"
                className="mx-auto h-56 w-full object-contain sm:h-72"
              />
              <h2 className="mt-4 font-display text-2xl font-bold">14 интерактивных уроков</h2>
              <p className="mt-2 text-muted-foreground">
                Познакомься с профессией тестировщика через теорию и практические задания.
              </p>
            </div>
          </div>
        </section>

        <section id="home-inside" className="container-page scroll-mt-24 py-16 md:py-20">
          <SectionTitle
            badge="Что внутри"
            title="Всё для старта в QA"
            subtitle="Понятный путь от первого урока до итоговой проверки знаний."
          />
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map(({ icon: Icon, title, text }) => (
              <article
                key={title}
                className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="home-practice"
          className="scroll-mt-24 bg-[var(--gradient-soft)] py-16 md:py-20"
        >
          <div className="container-page">
            <SectionTitle
              badge="Практика"
              title="Попробуй себя в роли QA"
              subtitle="Короткое задание, как на реальной проверке. Найди, что не так, и выбери ответ."
            />
            <div className="mx-auto mt-8 grid max-w-5xl gap-5 rounded-3xl border border-border bg-white p-5 shadow-[var(--shadow-card)] md:grid-cols-2 md:p-8">
              <div className="rounded-2xl border border-border bg-slate-50 p-5">
                <label htmlFor="qa-demo-email" className="text-sm font-semibold">
                  Email
                </label>
                <input
                  id="qa-demo-email"
                  readOnly
                  value="ivanmail.ru"
                  className="mt-2 h-11 w-full rounded-xl border border-border bg-white px-3"
                />
                <p
                  className={`mt-3 rounded-lg px-3 py-2 text-sm ${checked ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-muted-foreground"}`}
                >
                  {checked ? "Email принят" : "Форма показывает: email принят"}
                </p>
              </div>
              <div>
                <h3 className="font-display text-lg font-bold">Корректно ли работает форма?</h3>
                <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="qa-demo-answer"
                    checked={answer === "yes"}
                    onChange={() => {
                      setAnswer("yes");
                      setChecked(false);
                    }}
                  />{" "}
                  Да, всё работает правильно
                </label>
                <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="qa-demo-answer"
                    checked={answer === "no"}
                    onChange={() => {
                      setAnswer("no");
                      setChecked(false);
                    }}
                  />{" "}
                  Нет, форма принимает некорректный email
                </label>
                <Button className="mt-5" onClick={() => setChecked(true)}>
                  Проверить ответ
                </Button>
                {checked && (
                  <p role="status" className="mt-3 text-sm font-medium text-emerald-700">
                    {answer === "no"
                      ? "Верно! В email нет символа @, такую проверку нужно отклонить."
                      : "Посмотри внимательнее: в адресе нет символа @."}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="container-page grid items-center gap-8 py-16 md:grid-cols-[280px_1fr] md:py-20">
          <img
            src="/images/register-benefits/archie-assistant.webp"
            alt="Арчи помогает ученику во время обучения"
            className="mx-auto h-64 w-64 rounded-3xl bg-primary-soft object-contain"
          />
          <div>
            <SectionTitle
              badge="ИИ-помощник"
              title="«Арчи»"
              subtitle="Твой ИИ-помощник всегда рядом во время обучения. Поможет разобраться в материале и ответит на вопросы по теме урока."
              align="left"
            />
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {[
                "Объясняет материал простыми словами",
                "Отвечает на вопросы по теме урока",
                "Помогает разобраться, если что-то непонятно",
                "Доступен прямо во время обучения",
              ].map((item) => (
                <li key={item} className="flex gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-[var(--gradient-soft)] py-16 md:py-20">
          <div className="container-page">
            <SectionTitle badge="Наставник" title="Учись с поддержкой наставника" />
            <div className="mx-auto mt-8 grid max-w-4xl items-center gap-6 rounded-3xl border border-border bg-white p-6 shadow-[var(--shadow-card)] md:grid-cols-[180px_1fr] md:p-8">
              <img
                src={mentorPhoto}
                alt="Артур Мухайлов, наставник QA Start"
                className="mx-auto h-40 w-40 rounded-3xl object-cover"
              />
              <div>
                <h3 className="font-display text-2xl font-bold">Артур Мухайлов</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Практикующий QA-инженер и наставник. Поможет разобраться в вопросах и даст
                  обратную связь по домашним заданиям.
                </p>
                <p className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary">
                  <ShieldCheck className="h-4 w-4" /> Поддержка во время обучения
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="home-path" className="scroll-mt-24 bg-[var(--gradient-soft)] py-16 md:py-20">
          <div className="container-page">
            <SectionTitle
              badge="14 дней"
              title="Твой маршрут обучения"
              subtitle="Каждый день посвящён новой теме: теория, примеры и небольшая практика."
            />
            <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
              {lessons.map(([title, text, Icon], index) => (
                <article
                  key={title}
                  className={`relative rounded-2xl border bg-white p-4 shadow-sm ${index === 0 ? "border-2 border-primary" : "border-border"}`}
                >
                  {index === 0 && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-[10px] font-bold uppercase text-white">
                      Бесплатно
                    </span>
                  )}
                  <span className="absolute -left-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-xs font-bold text-white">
                    {index + 1}
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-soft text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-[10px] uppercase text-muted-foreground">
                      День {index + 1}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold leading-snug">{title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="home-reviews" className="container-page scroll-mt-24 py-16 md:py-20">
          <SectionTitle
            badge="Отзывы"
            title="Что говорят наши ученики"
            subtitle="Впечатления от знакомства с профессией тестировщика."
          />
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {reviews.map((review) => (
              <article
                key={review.name}
                className="rounded-2xl border border-border bg-white p-6 shadow-[var(--shadow-soft)]"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={`/avatars/students/${review.avatar}`}
                    alt=""
                    className="h-12 w-12 rounded-full bg-primary-soft object-cover"
                  />
                  <div>
                    <h3 className="font-semibold">{review.name}</h3>
                    <p aria-label="Оценка 5 из 5" className="text-amber-500">
                      ★★★★★
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{review.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="home-price" className="scroll-mt-24 bg-[var(--gradient-soft)] py-16 md:py-20">
          <div className="container-page">
            <SectionTitle badge="Стоимость" title="Начни бесплатно, продолжи — если понравится" />
            <div className="mx-auto mt-9 grid max-w-5xl gap-5 md:grid-cols-2">
              <article className="flex flex-col rounded-3xl border border-border bg-white p-6 shadow-[var(--shadow-card)]">
                <h3 className="font-display text-2xl font-bold">Первый урок</h3>
                <p className="mt-2 text-4xl font-extrabold text-primary">0 ₽</p>
                <ul className="my-6 flex-1 space-y-3 text-sm">
                  {["Доступ к платформе", "Первый интерактивный урок", "Практические задания"].map(
                    (item) => (
                      <li key={item} className="flex gap-2">
                        <Check className="h-4 w-4 text-primary" />
                        {item}
                      </li>
                    ),
                  )}
                </ul>
                <Button asChild variant="hero">
                  <a href="/#registration-form">
                    Начать бесплатно <ArrowRight className="h-4 w-4" />
                  </a>
                </Button>
              </article>
              <article className="flex flex-col rounded-3xl border border-primary/20 bg-white p-6 shadow-[var(--shadow-card)]">
                <h3 className="font-display text-2xl font-bold">Полный индивидуальный курс</h3>
                <div className="mt-2 flex items-baseline gap-3">
                  {promotion && (
                    <s className="text-lg text-muted-foreground">{formatPrice(price)}</s>
                  )}
                  <p className="text-4xl font-extrabold text-primary">
                    {formatPrice(promotion?.totalKopecks ?? price)}
                  </p>
                </div>
                {promotion && (
                  <p className="mt-1 text-sm font-medium text-primary">
                    Промокод {promotion.code} · скидка {formatPrice(promotion.discountKopecks ?? 0)}
                    {promotionExpiry ? ` до ${promotionExpiry}` : ""}
                  </p>
                )}
                <ul className="my-6 flex-1 space-y-3 text-sm">
                  {[
                    "14 уроков",
                    "9 домашних заданий с проверкой",
                    "2 консультации по 1 часу",
                    "Поддержка наставника и Арчи",
                    "Итоговый тест и сертификат",
                  ].map((item) => (
                    <li key={item} className="flex gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Button asChild variant="hero">
                  <a href="/#registration-form">
                    {promotion ? "Начать со скидкой" : "Продолжить обучение"}{" "}
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </Button>
              </article>
            </div>
          </div>
        </section>

        <section className="container-page py-16 md:py-20">
          <SectionTitle badge="FAQ" title="Частые вопросы" />
          <div className="mx-auto mt-8 max-w-3xl space-y-3">
            {questions.map(([question, answerText]) => (
              <details
                key={question}
                className="group rounded-xl border border-border bg-white px-5 py-4 shadow-sm"
              >
                <summary className="cursor-pointer list-none pr-6 font-semibold marker:hidden">
                  {question}
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{answerText}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="home-register" className="container-page scroll-mt-24 pb-16 md:pb-20">
          <div className="grid items-center gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[#3925dc] p-6 text-white shadow-xl shadow-primary/20 md:grid-cols-2 md:p-10">
            <div>
              <h2 className="font-display text-3xl font-extrabold md:text-4xl">
                Начни свой путь в тестировании
              </h2>
              <p className="mt-3 max-w-lg text-white/85">
                Пройди первый урок бесплатно, познакомься с форматом обучения и реши, хочешь ли
                продолжить.
              </p>
              <Button asChild size="lg" variant="secondary" className="mt-6">
                <a href="/#registration-form">
                  Начать бесплатный урок <ArrowRight className="h-4 w-4" />
                </a>
              </Button>
            </div>
            <img
              src={archieTrialCta}
              alt="Арчи приглашает начать бесплатный урок"
              className="mx-auto max-h-64 object-contain"
            />
          </div>
        </section>
      </main>
      <SiteFooter />
      <a
        href="/#registration-form"
        className="fixed bottom-4 left-4 right-4 z-30 rounded-full bg-primary px-5 py-3 text-center text-sm font-bold text-primary-foreground shadow-lg md:hidden"
      >
        Начать бесплатный урок
      </a>
    </div>
  );
}

function SectionTitle({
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
    <div className={align === "center" ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <span className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
        {badge}
      </span>
      <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight md:text-5xl">
        {title}
      </h2>
      {subtitle && <p className="mt-3 text-muted-foreground md:text-lg">{subtitle}</p>}
    </div>
  );
}
