import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, Lock, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { AuthPageLayout } from "@/components/auth-page-layout";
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
    <AuthPageLayout>
      <div
        data-testid="student-login-ready"
        data-hydrated={hydrated}
        className="mx-auto w-full max-w-xl space-y-5"
      >
        <div>
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Вход в личный кабинет
          </h2>
          <p className="mt-2 text-base leading-6 text-muted-foreground">
            Введи логин и пароль, чтобы продолжить обучение
          </p>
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
        <div className="space-y-4 border-t border-border pt-5 text-center text-sm text-muted-foreground">
          <p>
            Впервые здесь?{" "}
            <Link
              to="/register"
              className="font-semibold text-primary underline underline-offset-2"
            >
              Создать аккаунт
            </Link>
          </p>
          <p>
            Нужна помощь?{" "}
            <a
              href="https://vk.ru/qa_school"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline underline-offset-2"
            >
              Написать наставнику в VK
            </a>
          </p>
        </div>
      </div>
    </AuthPageLayout>
  );
}
