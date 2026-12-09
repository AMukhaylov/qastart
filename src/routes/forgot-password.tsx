import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/forgot-password")({ component: ForgotPasswordPage });

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMessage("Укажи корректный адрес электронной почты.");
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setSent(true);
      toast.success("Запрос на восстановление отправлен");
    } catch {
      setErrorMessage(
        "Не получилось отправить ссылку. Проверь email и попробуй позже или напиши наставнику.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-transparent font-sans">
      <SiteHeader showPublicNavigation={false} />
      <main className="container-page max-w-xl py-10">
        <Link to="/auth" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> Ко входу
        </Link>
        <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Mail className="h-6 w-6" />
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">
            {sent ? "Проверь почту" : "Восстановление пароля"}
          </h1>
          <p className="mt-2 text-base leading-6 text-muted-foreground">
            {sent
              ? `Если аккаунт с адресом ${email.trim()} найден, на него отправлена ссылка для смены пароля.`
              : "Укажи email, который вводил при регистрации. При регистрации подтверждать его не нужно."}
          </p>
          {sent ? (
            <div className="mt-6 rounded-xl bg-primary/5 p-4 text-sm leading-6 text-muted-foreground">
              Открой ссылку из письма и задай новый пароль. Если письмо не пришло, проверь папку
              «Спам» или обратись к наставнику.
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="recovery-email">Электронная почта</Label>
                <Input
                  id="recovery-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  maxLength={254}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-invalid={Boolean(errorMessage)}
                  aria-describedby={errorMessage ? "recovery-error" : undefined}
                />
                {errorMessage && (
                  <p id="recovery-error" className="text-sm text-destructive" role="alert">
                    {errorMessage}
                  </p>
                )}
              </div>
              <Button className="w-full" size="lg" disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? "Отправляем…" : "Отправить ссылку для восстановления"}
              </Button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
