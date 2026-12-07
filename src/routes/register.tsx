import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/integrations/supabase/client";
import {
  validateRegistration,
  type RegistrationContactType,
  type RegistrationErrors,
  type RegistrationValues,
} from "@/lib/registration-validation";
import { getPublicCourseOffer } from "@/server/commerce.functions";

export const Route = createFileRoute("/register")({ component: RegisterPage });

function signUpErrorMessage(message: string, status?: number) {
  const normalized = message.toLowerCase();
  if (status === 429 || normalized.includes("rate limit")) {
    return "Слишком много попыток регистрации. Подожди немного и попробуй снова.";
  }
  if (normalized.includes("already registered") || normalized.includes("already been registered")) {
    return "Этот адрес уже зарегистрирован. Войди в кабинет или восстанови пароль.";
  }
  if (normalized.includes("invalid email")) return "Проверь адрес электронной почты.";
  if (normalized.includes("password") || normalized.includes("weak")) {
    return "Не удалось принять пароль. Используй не менее 10 символов и попробуй снова.";
  }
  return "Не удалось создать аккаунт. Проверь данные и подключение к интернету.";
}

function RegistrationError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-sm text-destructive" role="alert">
      {message}
    </p>
  );
}

function RegisterPage() {
  const navigate = useNavigate();
  const [offer, setOffer] = useState<Awaited<ReturnType<typeof getPublicCourseOffer>> | null>(null);
  const [offerLoading, setOfferLoading] = useState(true);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [contactType, setContactType] = useState<RegistrationContactType>("telegram");
  const [contact, setContact] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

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

  function updatePassword(value: string) {
    setPassword(value);
    setErrors((current) => ({
      ...current,
      password: undefined,
      confirmation: confirmation && confirmation !== value ? "Пароли не совпадают." : undefined,
    }));
    setSubmitError("");
  }

  function updateConfirmation(value: string) {
    setConfirmation(value);
    setErrors((current) => ({
      ...current,
      confirmation: value && value !== password ? "Пароли не совпадают." : undefined,
    }));
    setSubmitError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    if (!offer?.registrationEnabled) {
      setSubmitError("Самостоятельная регистрация пока закрыта. Попробуй позже или оставь заявку.");
      return;
    }

    const values: RegistrationValues = {
      firstName,
      lastName,
      email,
      password,
      confirmation,
      contactType,
      contact,
      consent,
    };
    const validationErrors = validateRegistration(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setBusy(true);
    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
          data: {
            full_name: fullName,
            registration_type: "self_service",
            contact_type: contactType,
            contact: contact.trim(),
            consent_at: new Date().toISOString(),
          },
        },
      });

      if (error) {
        setSubmitError(signUpErrorMessage(error.message, error.status));
        return;
      }
      if (data.session) {
        toast.success("Аккаунт создан. Добро пожаловать в QA Start!");
        await navigate({ to: "/dashboard" });
        return;
      }
      setSent(true);
    } catch {
      setSubmitError("Не удалось связаться с сервером. Проверь интернет и попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  const contactPlaceholder: Record<RegistrationContactType, string> = {
    telegram: "@username или ссылка t.me",
    vk: "Ссылка на страницу или имя пользователя",
    max: "Номер телефона или ссылка на профиль MAX",
    email: "name@example.com",
  };

  return (
    <div className="min-h-screen bg-background font-sans">
      <SiteHeader showPublicNavigation={false} />
      <main className="container-page max-w-xl py-10">
        <Link to="/auth" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> Ко входу
        </Link>
        <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <h1 className="font-display text-[30px] font-extrabold leading-tight tracking-tight text-foreground">
            {sent ? "Спасибо, что решил попробовать!" : "Регистрация в QA Start"}
          </h1>
          <p className="mt-2 font-sans text-base leading-6 text-muted-foreground">
            {sent
              ? "Мы создали аккаунт QA Start, чтобы ты мог начать с бесплатного первого урока. Подтверди почту по ссылке из письма."
              : "Создай кабинет и начни с бесплатного первого урока."}
          </p>
          {offerLoading ? (
            <p className="mt-6 rounded-xl bg-muted p-4 text-sm text-muted-foreground">
              Проверяем доступ к регистрации…
            </p>
          ) : !offer?.registrationEnabled ? (
            <p className="mt-6 rounded-xl bg-muted p-4 text-sm text-muted-foreground">
              Регистрация временно закрыта. Оставь заявку, и наставник поможет начать обучение.
            </p>
          ) : sent ? (
            <div className="mt-6 rounded-xl bg-primary/5 p-5">
              <h2 className="font-display text-xl font-bold">Подтверди почту</h2>
              <p className="mt-2 font-sans text-base leading-6 text-muted-foreground">
                Ссылка для подтверждения уже отправлена. Перейди по ней, чтобы активировать кабинет
                и открыть первый бесплатный урок.
              </p>
            </div>
          ) : (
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
                  maxLength={254}
                  required
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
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
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="password">Пароль</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      minLength={10}
                      maxLength={128}
                      required
                      className="pr-11"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? "password-error" : undefined}
                      value={password}
                      onChange={(event) => {
                        updatePassword(event.target.value);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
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
                  <Label htmlFor="confirm">Повтори пароль</Label>
                  <div className="relative">
                    <Input
                      id="confirm"
                      type={showConfirmation ? "text" : "password"}
                      autoComplete="new-password"
                      maxLength={128}
                      required
                      className="pr-11"
                      aria-invalid={Boolean(errors.confirmation)}
                      aria-describedby={errors.confirmation ? "confirm-error" : undefined}
                      value={confirmation}
                      onChange={(event) => {
                        updateConfirmation(event.target.value);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmation((current) => !current)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={showConfirmation ? "Скрыть пароль" : "Показать пароль"}
                    >
                      {showConfirmation ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.confirmation && (
                    <p id="confirm-error" className="text-sm text-destructive" role="alert">
                      {errors.confirmation}
                    </p>
                  )}
                </div>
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
                    <option value="email">Электронная почта</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact">Контакт</Label>
                  <Input
                    id="contact"
                    required
                    maxLength={200}
                    type={contactType === "email" ? "email" : "text"}
                    autoComplete={contactType === "email" ? "email" : "off"}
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
              <Button className="w-full font-sans text-base" size="lg" disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? "Создаём аккаунт…" : "Создать аккаунт"}
              </Button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
