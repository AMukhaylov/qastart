import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, GraduationCap, Loader2, Lock, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { HolidayGarland } from "@/components/holiday-garland";
import { supabase } from "@/integrations/supabase/client";
import { loginWithUsername } from "@/server/login.functions";

export const Route = createFileRoute("/auth")({ component: AuthPage });

function AuthPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
    if (!loading && user) navigate({ to: "/dashboard" });
  }, [loading, user, navigate]);
  async function handleLogin() {
    const normalizedLogin = login.trim();

    if (normalizedLogin.includes("@")) {
      toast.error("Ученик с таким логином не найден.");
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,40}$/.test(normalizedLogin)) {
      toast.error("Логин содержит латинские буквы, цифры и символ _.");
      return;
    }

    if (!password) {
      toast.error("Введите пароль.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginWithUsername({ data: { login: normalizedLogin, password } });
      const { error } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      if (error) throw error;
      toast.success(result.isFirstLogin ? "Добро пожаловать в QA Start!" : "С возвращением!");
      navigate({ to: "/dashboard" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      toast.error(
        message.startsWith("[") ? "Неверный логин или пароль." : message || "Не удалось войти",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleLoginKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;

    event.preventDefault();
    void handleLogin();
  }
  return (
    <div>
      <HolidayGarland />
      <div
        data-testid="student-login-ready"
        data-hydrated={hydrated}
        className="grid min-h-[calc(100vh-7rem)] lg:grid-cols-2"
      >
        <div className="relative hidden overflow-hidden bg-[var(--gradient-soft)] text-foreground lg:flex">
          <div className="flex w-full flex-col justify-between p-12 xl:p-16">
            <Link to="/" className="inline-flex w-fit items-center gap-2 text-sm font-medium">
              <ArrowLeft className="h-4 w-4" /> На главную
            </Link>
            <div className="mx-auto w-full max-w-2xl">
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
                  <GraduationCap className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xl font-bold">QA школа</div>
                  <div className="text-sm text-muted-foreground">Тестирование • Курс</div>
                </div>
              </div>
              <h1 className="font-display text-4xl font-extrabold leading-tight xl:text-5xl">
                С возвращением в QA Start
              </h1>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted-foreground">
                Продолжай обучение, возвращайся к урокам и сохраняй свой темп.
              </p>
              <img
                src="/images/archie-opens-learning-path.png"
                alt="Арчи приглашает продолжить обучение в QA Start"
                className="mt-5 w-full max-w-[39rem] object-contain"
                fetchPriority="high"
                decoding="async"
              />
            </div>
            <div className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} QA школа
            </div>
          </div>
        </div>
        <main className="flex items-center justify-center bg-[var(--gradient-soft)] p-5 sm:p-8 lg:p-12">
          <div
            className="w-full max-w-lg rounded-3xl border border-primary/10 bg-white/90 p-6 shadow-[var(--shadow-soft)] sm:p-8 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
            role="form"
          >
            <Link
              to="/"
              className="mb-6 hidden items-center gap-2 text-sm text-muted-foreground hover:text-primary lg:inline-flex"
            >
              <ArrowLeft className="h-4 w-4" /> На главную
            </Link>
            <div className="mb-5 flex items-center gap-3 lg:hidden">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="font-bold">QA школа</div>
                <div className="text-xs text-muted-foreground">Тестирование • Курс</div>
              </div>
            </div>
            <Link
              to="/"
              className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" /> На главную
            </Link>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">
                Добро пожаловать в QA Start
              </h1>
              <p className="mt-2 text-muted-foreground">Попробуй профессию QA за 14 дней.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="login">Логин</Label>
              <div className="relative">
                <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="login"
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  onKeyDown={handleLoginKeyDown}
                  className="h-12 pl-10"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Пароль</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={handleLoginKeyDown}
                  className="h-12 pl-10 pr-11"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="-mt-2 text-right">
              <Link
                to="/forgot-password"
                className="text-sm font-medium text-primary underline underline-offset-2"
              >
                Забыли пароль?
              </Link>
            </div>
            <Button
              type="button"
              variant="hero"
              size="xl"
              className="w-full"
              disabled={submitting}
              onClick={() => void handleLogin()}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />} Войти
            </Button>
            <div className="border-t border-border pt-5 text-center text-sm text-muted-foreground">
              <p>
                Нужна помощь с доступом?{" "}
                <a
                  href="https://vk.ru/qa_school"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0077ff] underline decoration-[#0077ff]/30 underline-offset-2 transition-colors hover:text-[#0066dd]"
                >
                  Напиши наставнику в VK
                </a>
                .
              </p>
              <p className="mt-4">
                Впервые здесь?{" "}
                <Link
                  to="/register"
                  className="font-semibold text-primary underline underline-offset-2"
                >
                  Создать аккаунт
                </Link>
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
