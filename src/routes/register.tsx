import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { supabase } from "@/integrations/supabase/client";
import {
  validateRegistration,
  type RegistrationContactType,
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

function RegisterPage() {
  const navigate = useNavigate();
  const [offer, setOffer] = useState<Awaited<ReturnType<typeof getPublicCourseOffer>> | null>(null);
  const [offerLoading, setOfferLoading] = useState(true);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [contactType, setContactType] = useState<RegistrationContactType>("telegram");
  const [contact, setContact] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<{ login: string; password: string } | null>(null);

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
      contactType,
      contact,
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
          contactType,
          contact: contact.trim(),
          consent: true,
        },
      });
      const { error } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      setCredentials({ login: result.login, password: result.password });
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

  const contactPlaceholder: Record<RegistrationContactType, string> = {
    telegram: "@username или ссылка t.me",
    vk: "Ссылка на страницу или имя пользователя",
    max: "Номер телефона или ссылка на профиль MAX",
  };
  const freeLessonText = freeLessonsLabel(offer?.trialDays ?? []);
  const price = new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format((offer?.priceKopecks ?? 500000) / 100);

  return (
    <div className="min-h-screen bg-background font-sans flex flex-col">
      <SiteHeader />
      <main className="container-page max-w-xl flex-1 py-10">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> На главную
        </Link>
        <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <h1 className="font-display text-[30px] font-extrabold leading-tight tracking-tight text-foreground">
            {credentials ? "Ты в QA Start!" : "Регистрация в QA Start"}
          </h1>
          <p className="mt-2 font-sans text-base leading-6 text-muted-foreground">
            {credentials
              ? "Аккаунт создан, ты уже вошёл. Сохрани логин и пароль — они понадобятся для следующих входов."
              : "Создай кабинет и начни учиться сразу после регистрации. Подтверждать email не нужно."}
          </p>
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
              <div className="mt-6 rounded-xl bg-primary/5 p-4 text-sm leading-6">
                <p className="font-semibold text-foreground">{freeLessonText}</p>
                <p className="mt-1 text-muted-foreground">
                  Продолжить обучение можно будет с наставником; стоимость полного курса — {price}.
                  Сейчас оплачивать ничего не нужно.
                </p>
              </div>
              <form onSubmit={submit} noValidate className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="first">Имя</Label>
                    <Input
                      id="first"
                      autoComplete="given-name"
                      maxLength={60}
                      required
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
                    <Label htmlFor="last">Фамилия (необязательно)</Label>
                    <Input
                      id="last"
                      autoComplete="family-name"
                      maxLength={60}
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
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Электронная почта</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="none"
                    maxLength={254}
                    required
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "email-error" : "email-help"}
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      updateField("email");
                    }}
                  />
                  <p id="email-help" className="text-xs leading-5 text-muted-foreground">
                    Нужна для восстановления пароля. Письмо для подтверждения регистрации не
                    отправляется.
                  </p>
                  {errors.email && (
                    <p id="email-error" className="text-sm text-destructive" role="alert">
                      {errors.email}
                    </p>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-[0.8fr_1.2fr]">
                  <div className="space-y-2">
                    <Label htmlFor="contactType">Как связаться</Label>
                    <select
                      id="contactType"
                      className="h-12 w-full rounded-md border border-input bg-background px-3 font-sans text-base"
                      value={contactType}
                      onChange={(event) => {
                        setContactType(event.target.value as RegistrationContactType);
                        updateField("contactType");
                      }}
                    >
                      <option value="telegram">Telegram</option>
                      <option value="vk">ВКонтакте</option>
                      <option value="max">MAX</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="contact">Контакт</Label>
                    <Input
                      id="contact"
                      required
                      maxLength={200}
                      autoComplete="off"
                      placeholder={contactPlaceholder[contactType]}
                      aria-invalid={Boolean(errors.contact)}
                      aria-describedby={errors.contact ? "contact-error" : undefined}
                      value={contact}
                      onChange={(event) => {
                        setContact(event.target.value);
                        updateField("contact");
                      }}
                    />
                    {errors.contact && (
                      <p id="contact-error" className="text-sm text-destructive" role="alert">
                        {errors.contact}
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="flex items-start gap-3 rounded-xl border border-border p-4 font-sans text-base leading-6">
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
                <RegistrationError message={submitError} />
                <Button
                  className="w-full font-sans text-base"
                  size="lg"
                  disabled={busy || offerLoading}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy
                    ? "Создаём аккаунт…"
                    : offerLoading
                      ? "Проверяем доступ…"
                      : "Создать аккаунт и начать бесплатно"}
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
