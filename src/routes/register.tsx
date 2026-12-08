import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { supabase } from "@/integrations/supabase/client";
import {
  validateRegistration,
  type RegistrationErrors,
  type RegistrationValues,
} from "@/lib/registration-validation";
import { getPublicCourseOffer } from "@/server/commerce.functions";
import { registerStudent } from "@/server/self-registration.functions";

export const Route = createFileRoute("/register")({ component: RegisterPage });

function RegistrationError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-sm text-destructive" role="alert">
      {message}
    </p>
  );
}

function freeLessonsLabel(days: number[]) {
  const sorted = [...new Set(days)].sort((left, right) => left - right);
  if (sorted.length === 0) return "Бесплатные уроки пока недоступны.";
  if (sorted.every((day, index) => day === index + 1)) {
    if (sorted.length === 1) return "Первый урок бесплатно.";
    const word = sorted.length >= 2 && sorted.length <= 4 ? "урока" : "уроков";
    return `Первые ${sorted.length} ${word} бесплатно.`;
  }
  return `Бесплатно доступны уроки: ${sorted.join(", ")}.`;
}

const REGISTRATION_BENEFITS = [
  {
    title: "14 интерактивных уроков.",
    description: "Познакомься с профессией тестировщика через теорию и практические задания.",
    image: "/images/register-benefits/lessons.png",
    alt: "Арчи проходит уроки курса и следит за прогрессом",
  },
  {
    title: "Наставник всегда рядом.",
    description: "Получай поддержку практикующего QA-инженера на протяжении обучения.",
    image: "/images/register-benefits/mentor.png",
    alt: "Арчи общается с наставником по видеосвязи",
  },
  {
    title: "Персональная проверка заданий.",
    description:
      "Я лично проверю твои работы, объясню ошибки и помогу разобраться в сложных моментах.",
    image: "/images/register-benefits/homework-review.png",
    alt: "Наставник разбирает с Арчи проверенное задание",
  },
  {
    title: "Две индивидуальные консультации.",
    description: "Две личные онлайн-встречи по 60 минут, посвящённые твоим вопросам и развитию.",
    image: "/images/register-benefits/consultations.png",
    alt: "Арчи участвует в онлайн-консультациях и планирует время встречи",
  },
  {
    title: "Твой ИИ-помощник Арчи.",
    description: "Поможет разобраться в теории и сложных терминах во время изучения уроков.",
    image: "/images/register-benefits/archie-assistant.png",
    alt: "Арчи помогает ученику в диалоге во время обучения",
  },
  {
    title: "Практические тренажёры.",
    description: "Пробуй инструменты тестировщика и закрепляй знания на практике.",
    image: "/images/register-benefits/practice-lab.png",
    alt: "Арчи исследует интерфейс и находит ошибки в учебной лаборатории",
  },
  {
    title: "Сертификат об обучении.",
    description: "Получи сертификат после успешного прохождения курса.",
    image: "/images/register-benefits/certificate.png",
    alt: "Арчи отмечает успешное выполнение заданий и получение сертификата",
  },
  {
    title: "Твоя дорожная карта в IT.",
    description: "Узнай, что изучать дальше и как продолжить развитие в профессии тестировщика.",
    image: "/images/register-benefits/roadmap.png",
    alt: "Арчи строит карьерный маршрут к цели в QA",
  },
];

function RegisterPage() {
  const navigate = useNavigate();
  const [offer, setOffer] = useState<Awaited<ReturnType<typeof getPublicCourseOffer>> | null>(null);
  const [offerLoading, setOfferLoading] = useState(true);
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
  const [carouselInteracted, setCarouselInteracted] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setSlideProgress(0);
    if (carouselInteracted) return;
    const frame = window.requestAnimationFrame(() => setSlideProgress(100));
    const timer = window.setTimeout(() => {
      setActiveBenefit((current) => (current + 1) % REGISTRATION_BENEFITS.length);
    }, 7000);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [activeBenefit, carouselInteracted]);

  function showBenefit(index: number) {
    setCarouselInteracted(true);
    setActiveBenefit((index + REGISTRATION_BENEFITS.length) % REGISTRATION_BENEFITS.length);
  }

  useEffect(() => {
    let active = true;
    void getPublicCourseOffer()
      .then((result) => {
        if (active) setOffer(result);
      })
      .catch(() => {
        if (active) setOffer(null);
      })
      .finally(() => {
        if (active) setOfferLoading(false);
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
    if (!offer?.registrationEnabled || !offer.trialEnabled) {
      setSubmitError(
        "Самостоятельная регистрация временно закрыта. Попробуй позже или свяжись с наставником через страницу контактов.",
      );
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
      const { error } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      setCredentials({ login: result.login, password });
      if (error) {
        setSubmitError(
          "Аккаунт создан, но автоматический вход не сработал. Сохрани данные и войди вручную.",
        );
        return;
      }
      toast.success("Аккаунт создан. Первые уроки уже ждут тебя!");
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

  const freeLessonText = freeLessonsLabel(offer?.trialDays ?? []);
  const price = new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format((offer?.priceKopecks ?? 500000) / 100);

  return (
    <div className="min-h-screen bg-background font-sans flex flex-col">
      <SiteHeader />
      <main className="container-page flex-1 py-8 md:py-10">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> На главную
        </Link>
        <section
          className="mx-auto mt-5 flex h-[580px] max-w-6xl flex-col rounded-3xl bg-[#f3f1ff] px-5 pb-4 pt-6 sm:h-[420px] sm:px-8 md:px-10"
          aria-label="Преимущества QA Start"
          aria-roledescription="карусель"
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const startX = touchStartX.current;
            const endX = event.changedTouches[0]?.clientX;
            touchStartX.current = null;
            if (startX === null || endX === undefined) return;
            const delta = endX - startX;
            if (Math.abs(delta) < 48) return;
            showBenefit(activeBenefit + (delta < 0 ? 1 : -1));
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") showBenefit(activeBenefit - 1);
            if (event.key === "ArrowRight") showBenefit(activeBenefit + 1);
          }}
          onFocusCapture={() => setCarouselInteracted(true)}
          tabIndex={0}
        >
          <div className="flex min-h-0 flex-1 flex-col items-center justify-between gap-3 sm:flex-row sm:gap-8">
            <div
              key={activeBenefit}
              className="flex w-full flex-1 animate-in fade-in duration-500 sm:max-w-[46%]"
              aria-live={carouselInteracted ? "polite" : "off"}
            >
              <div className="my-auto">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Преимущество курса {activeBenefit + 1} из {REGISTRATION_BENEFITS.length}
                </p>
                <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-foreground sm:text-4xl">
                  {REGISTRATION_BENEFITS[activeBenefit].title}
                </h1>
                <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
                  {REGISTRATION_BENEFITS[activeBenefit].description}
                </p>
                {activeBenefit === 0 && (
                  <p className="mt-3 text-base font-medium text-primary">
                    Первые 2 урока — БЕСПЛАТНО
                  </p>
                )}
              </div>
            </div>
            <div
              key={`image-${activeBenefit}`}
              className="flex h-[270px] w-full shrink-0 animate-in fade-in duration-500 items-center justify-center sm:h-full sm:w-[52%]"
            >
              <img
                src={REGISTRATION_BENEFITS[activeBenefit].image}
                alt={REGISTRATION_BENEFITS[activeBenefit].alt}
                className="h-full w-full object-contain"
                loading={activeBenefit === 0 ? "eager" : "lazy"}
                draggable={false}
              />
            </div>
          </div>
          <div className="mt-2 flex items-center justify-center gap-3 text-primary">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Предыдущий слайд"
              onClick={() => showBenefit(activeBenefit - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div
              key={activeBenefit}
              className="flex w-48 items-center gap-1.5 sm:w-64"
              role="group"
              aria-label={`Слайд ${activeBenefit + 1} из ${REGISTRATION_BENEFITS.length}`}
            >
              {REGISTRATION_BENEFITS.map((benefit, index) => (
                <button
                  key={benefit.title}
                  type="button"
                  className="relative h-2 flex-1 overflow-hidden rounded-full bg-primary/20 transition-colors hover:bg-primary/30"
                  aria-label={`Слайд ${index + 1}: ${benefit.title}`}
                  aria-current={activeBenefit === index ? "true" : undefined}
                  onClick={() => showBenefit(index)}
                >
                  <span
                    className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-[7000ms] ease-linear"
                    style={{
                      width:
                        index < activeBenefit
                          ? "100%"
                          : index === activeBenefit
                            ? `${slideProgress}%`
                            : "0%",
                    }}
                  />
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Следующий слайд"
              onClick={() => showBenefit(activeBenefit + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </section>

        <section className="mx-auto mt-6 max-w-4xl rounded-[2rem] border border-primary/10 bg-gradient-to-br from-card via-card to-primary/[0.05] p-5 shadow-xl shadow-primary/5 sm:p-8">
          <div className="mx-auto mb-3 flex w-fit items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold tracking-wide text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            БЕСПЛАТНЫЙ СТАРТ
          </div>
          <h2 className="text-center font-display text-2xl font-bold leading-tight tracking-tight text-foreground">
            {credentials ? "Ты в QA Start!" : "Форма регистрации"}
          </h2>
          <p className="mt-1 text-center font-sans text-sm leading-6 text-muted-foreground">
            {credentials
              ? "Аккаунт создан, ты уже вошёл. Сохрани логин и пароль — они понадобятся для следующих входов."
              : "Создай аккаунт и получи доступ к первым урокам. Подтверждать email не нужно."}
          </p>
          {!credentials && (
            <p className="mt-1 text-center text-base text-muted-foreground">
              {freeLessonText}{" "}
              <strong className="font-bold text-foreground">
                Полный курс со всеми описанными преимуществами — {price}.
              </strong>
            </p>
          )}
          {!offerLoading && (!offer?.registrationEnabled || !offer.trialEnabled) ? (
            <p className="mt-6 rounded-xl bg-muted p-4 text-sm text-muted-foreground">
              Регистрация временно закрыта. Попробуй позже или свяжись с наставником через страницу
              контактов.
            </p>
          ) : credentials ? (
            <div className="mt-6 space-y-4 rounded-2xl bg-primary/5 p-5">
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
                {freeLessonText} Если захочешь продолжить, стоимость полного курса — {price};
                продолжение подключит наставник. Для восстановления пароля используй указанный email
                или напиши наставнику.
              </p>
              <Button
                className="w-full"
                size="lg"
                onClick={() => void navigate({ to: "/dashboard" })}
              >
                Перейти в кабинет
              </Button>
            </div>
          ) : (
            <>
              <form
                onSubmit={submit}
                noValidate
                className="mt-6 grid gap-x-5 gap-y-4 sm:grid-cols-2"
              >
                <div className="space-y-2">
                  <Label htmlFor="first">Имя</Label>
                  <Input
                    id="first"
                    autoComplete="given-name"
                    maxLength={60}
                    required
                    className="h-11 rounded-xl bg-background/80 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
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
                    className="h-11 rounded-xl bg-background/80 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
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
                    className="h-11 rounded-xl bg-background/80 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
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
                      className="h-11 rounded-xl bg-background/80 pr-12 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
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
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
                      className="h-11 rounded-xl bg-background/80 pr-12 shadow-sm transition-shadow focus-visible:shadow-md focus-visible:shadow-primary/10"
                      aria-invalid={Boolean(errors.passwordConfirmation)}
                      aria-describedby={
                        errors.passwordConfirmation ? "password-confirmation-error" : undefined
                      }
                      value={passwordConfirmation}
                      onChange={(event) => {
                        setPasswordConfirmation(event.target.value);
                        updateField("passwordConfirmation");
                      }}
                    />
                    <button
                      type="button"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                      aria-label={showPasswordConfirmation ? "Скрыть пароль" : "Показать пароль"}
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
                  <label className="flex items-start gap-3 rounded-2xl border border-border/70 bg-background/70 p-4 font-sans text-sm leading-6 sm:text-base">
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
                    <p id="consent-error" className="mt-2 text-sm text-destructive" role="alert">
                      {errors.consent}
                    </p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <RegistrationError message={submitError} />
                </div>
                <Button
                  className="w-full rounded-xl font-sans text-base shadow-lg shadow-primary/20 transition-transform hover:-translate-y-0.5 sm:col-span-2"
                  size="lg"
                  disabled={busy || offerLoading}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy
                    ? "Создаём аккаунт…"
                    : offerLoading
                      ? "Проверяем доступ…"
                      : "Зарегистрироваться"}
                </Button>
              </form>
            </>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
