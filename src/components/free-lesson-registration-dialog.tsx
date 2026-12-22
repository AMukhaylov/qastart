import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Copy, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  validateRegistration,
  type RegistrationErrors,
  type RegistrationValues,
} from "@/lib/registration-validation";
import { formatRuble } from "@/lib/currency";
import { getPublicPromotionQuote } from "@/server/commerce.functions";
import { registerStudent } from "@/server/self-registration.functions";
import { trackVkGoal, trackVkGoalOnce } from "@/lib/vk-pixel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const REGISTRATION_CREDENTIALS_HANDOFF_KEY = "qastart:registration-credentials:pending";

type FreeLessonRegistrationDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialPromoCode?: string;
  freeLessonVisitorId?: string;
};

export function FreeLessonRegistrationDialog({
  open,
  onOpenChange,
  initialPromoCode,
  freeLessonVisitorId,
}: FreeLessonRegistrationDialogProps) {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);
  const [promoExpanded, setPromoExpanded] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoMessage, setPromoMessage] = useState("");
  const [promoQuote, setPromoQuote] = useState<{
    code: string;
    priceKopecks: number;
    discountKopecks: number;
    totalKopecks: number;
  } | null>(null);
  const [credentials, setCredentials] = useState<{
    login: string;
    password: string;
    emailSent: boolean;
  } | null>(null);
  const lastInitialPromoCode = useRef<string | null>(null);

  function clearError(key: keyof RegistrationValues) {
    setErrors((current) => ({ ...current, [key]: undefined }));
    setSubmitError("");
  }

  const applyPromoCode = useCallback(
    async (value = promoCode) => {
      const normalized = value.trim().toUpperCase();
      if (!normalized) return;
      setPromoBusy(true);
      setPromoMessage("");
      try {
        const result = await getPublicPromotionQuote({ data: { code: normalized } });
        if (!result.valid) {
          setPromoQuote(null);
          setPromoMessage(result.reason);
          return;
        }
        setPromoCode(result.code);
        setPromoQuote(result);
        setPromoMessage(`Промокод применён. Твоя скидка — ${formatRuble(result.discountKopecks)}.`);
      } catch (error) {
        setPromoQuote(null);
        setPromoMessage(error instanceof Error ? error.message : "Не удалось проверить промокод");
      } finally {
        setPromoBusy(false);
      }
    },
    [promoCode],
  );

  useEffect(() => {
    const normalized = initialPromoCode?.trim().toUpperCase();
    if (!open || !normalized || lastInitialPromoCode.current === normalized) return;
    lastInitialPromoCode.current = normalized;
    setPromoExpanded(true);
    setPromoCode(normalized);
    void applyPromoCode(normalized);
  }, [applyPromoCode, initialPromoCode, open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    if (authLoading || user) {
      setSubmitError("У тебя уже есть аккаунт. Войди в него, чтобы продолжить обучение.");
      return;
    }

    const values: RegistrationValues = { firstName, email, password, consent };
    const validationErrors = validateRegistration(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setBusy(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const result = await registerStudent({
        data: {
          firstName: firstName.trim(),
          email: normalizedEmail,
          password,
          consent: true,
          ...(freeLessonVisitorId ? { freeLessonVisitorId } : {}),
          ...(promoQuote ? { promoCode: promoQuote.code } : {}),
        },
      });
      trackVkGoal("registration_complete");
      if (freeLessonVisitorId) {
        trackVkGoalOnce("free_lesson_registration_complete", freeLessonVisitorId);
      }
      try {
        window.sessionStorage.setItem(
          REGISTRATION_CREDENTIALS_HANDOFF_KEY,
          JSON.stringify({
            login: result.login,
            password,
            email: normalizedEmail,
            credentialsEmailSent: result.credentialsEmailSent,
          }),
        );
      } catch {
        // Continue registration even if the browser blocks tab-scoped storage.
      }
      const { error } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      if (error) {
        window.sessionStorage.removeItem(REGISTRATION_CREDENTIALS_HANDOFF_KEY);
        setCredentials({
          login: result.login,
          password,
          emailSent: result.credentialsEmailSent,
        });
        setSubmitError(
          "Аккаунт создан, но автоматический вход не сработал. Сохрани данные и войди вручную.",
        );
        return;
      }
      toast.success("Аккаунт создан. Первые уроки уже ждут тебя!");
      onOpenChange(false);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto border-0 bg-transparent p-0 shadow-2xl">
        <DialogTitle className="sr-only">Регистрация в QA Start</DialogTitle>
        <DialogDescription className="sr-only">
          Создай аккаунт и продолжи обучение после бесплатного урока.
        </DialogDescription>
        <div className="grid overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary to-[#3925dc] text-primary-foreground md:grid-cols-2">
          <div className="flex min-h-56 flex-col items-center justify-center px-6 py-7 text-center sm:px-10 md:min-h-[36rem]">
            <h2 className="max-w-lg font-display text-3xl font-extrabold leading-tight sm:text-4xl">
              «Большие перемены начинаются с маленьких шагов!»
            </h2>
            <img
              src="/images/archie-learning-path-portrait.png"
              alt="Арчи приглашает начать обучение и показывает путь к первому уроку"
              className="mt-3 max-h-56 w-full max-w-sm object-contain sm:max-h-72 md:mt-6 md:max-h-[25rem]"
            />
          </div>

          <div className="bg-white p-5 text-foreground sm:p-8">
            <h2 className="text-center font-display text-2xl font-bold sm:text-3xl">
              {credentials ? "Твой аккаунт создан" : "Регистрация"}
            </h2>
            <p className="mt-2 text-center leading-6 text-muted-foreground">
              Создай аккаунт, познакомься с платформой и продолжи обучение.
            </p>

            {credentials ? (
              <div className="mt-6 space-y-4 rounded-2xl bg-primary/[0.05] p-5">
                <p className="text-sm leading-6 text-muted-foreground" role="status">
                  {credentials.emailSent
                    ? "Отправили логин и пароль на указанную почту. Если письма нет во входящих, проверь папку «Спам»."
                    : "Не удалось отправить письмо с данными. Скопируй их здесь и сохрани."}
                </p>
                <div>
                  <p className="text-sm text-muted-foreground">Логин</p>
                  <p className="mt-1 break-all font-mono text-lg font-semibold">
                    {credentials.login}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Email для восстановления</p>
                  <p className="mt-1 break-all font-medium">{email}</p>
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
                  onClick={copyCredentials}
                >
                  <Copy className="h-4 w-4" /> Скопировать логин и пароль
                </Button>
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => void navigate({ to: "/dashboard", replace: true })}
                >
                  Открыть личный кабинет <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="mt-6 grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="free-registration-first">Имя</Label>
                  <Input
                    id="free-registration-first"
                    autoComplete="given-name"
                    maxLength={60}
                    required
                    value={firstName}
                    aria-invalid={Boolean(errors.firstName)}
                    onChange={(event) => {
                      setFirstName(event.target.value);
                      clearError("firstName");
                    }}
                  />
                  {errors.firstName && (
                    <p className="text-sm text-destructive">{errors.firstName}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="free-registration-email">Электронная почта</Label>
                  <Input
                    id="free-registration-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="none"
                    maxLength={254}
                    required
                    value={email}
                    aria-invalid={Boolean(errors.email)}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      clearError("email");
                    }}
                  />
                  {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="free-registration-password">Пароль</Label>
                  <div className="relative">
                    <Input
                      id="free-registration-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      maxLength={72}
                      required
                      className="pr-11"
                      value={password}
                      aria-invalid={Boolean(errors.password)}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        clearError("password");
                      }}
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-900"
                      aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
                </div>
                <div className="space-y-2">
                  <button
                    type="button"
                    className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
                    aria-expanded={promoExpanded}
                    onClick={() => setPromoExpanded((value) => !value)}
                  >
                    {promoExpanded ? "Скрыть поле промокода" : "Есть промокод?"}
                  </button>
                  {promoExpanded && (
                    <div className="space-y-2 rounded-xl bg-primary/[0.04] p-3">
                      <div className="flex gap-2">
                        <Input
                          value={promoCode}
                          onChange={(event) => {
                            setPromoCode(event.target.value.toUpperCase());
                            setPromoQuote(null);
                            setPromoMessage("");
                          }}
                          maxLength={40}
                          autoCapitalize="characters"
                          placeholder="Введи промокод"
                          aria-label="Промокод"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={promoBusy || !promoCode.trim()}
                          onClick={() => void applyPromoCode(promoCode)}
                        >
                          {promoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Применить"}
                        </Button>
                      </div>
                      {promoMessage && (
                        <p
                          className={`text-sm ${promoQuote ? "text-emerald-700" : "text-destructive"}`}
                          role="status"
                        >
                          {promoMessage}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-900">
                    <input
                      className="mt-1"
                      type="checkbox"
                      checked={consent}
                      aria-invalid={Boolean(errors.consent)}
                      onChange={(event) => {
                        setConsent(event.target.checked);
                        clearError("consent");
                      }}
                    />
                    <span>
                      Соглашаюсь на обработку персональных данных по{" "}
                      <a className="text-primary underline" href="/privacy" target="_blank">
                        политике конфиденциальности
                      </a>
                      .
                    </span>
                  </label>
                  {errors.consent && (
                    <p className="mt-2 text-sm text-destructive">{errors.consent}</p>
                  )}
                </div>
                {submitError && (
                  <p className="text-sm text-destructive" role="alert">
                    {submitError}
                  </p>
                )}
                <Button
                  type="submit"
                  size="lg"
                  disabled={busy || promoBusy || authLoading || Boolean(user)}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy
                    ? "Создаём аккаунт…"
                    : authLoading
                      ? "Проверяем аккаунт…"
                      : user
                        ? "У тебя уже есть аккаунт"
                        : "Начать обучение"}
                </Button>
              </form>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
