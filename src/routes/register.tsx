import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/integrations/supabase/client";
import { getPublicCourseOffer } from "@/server/commerce.functions";

export const Route = createFileRoute("/register")({ component: RegisterPage });

function RegisterPage() {
  const navigate = useNavigate();
  const [offer, setOffer] = useState<Awaited<ReturnType<typeof getPublicCourseOffer>> | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [contactType, setContactType] = useState("telegram");
  const [contact, setContact] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    void getPublicCourseOffer()
      .then(setOffer)
      .catch(() => setOffer(null));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!offer?.registrationEnabled)
      return toast.error("Самостоятельная регистрация пока закрыта.");
    if (password.length < 10) return toast.error("Пароль должен содержать не менее 10 символов.");
    if (password !== confirmation) return toast.error("Пароли не совпадают.");
    if (!consent || !contact.trim()) return toast.error("Укажи контакт и подтверди согласие.");
    setBusy(true);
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
    setBusy(false);
    if (error)
      return toast.error(
        error.message.includes("already registered")
          ? "Этот адрес уже зарегистрирован. Войди в кабинет или восстанови пароль."
          : "Не удалось зарегистрироваться. Проверь данные и попробуй снова.",
      );
    if (data.session) {
      await navigate({ to: "/dashboard" });
      return;
    }
    setSent(true);
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader showPublicNavigation={false} />
      <main className="container-page max-w-xl py-10">
        <Link to="/auth" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> Ко входу
        </Link>
        <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <h1 className="text-3xl font-bold">Регистрация в QA Start</h1>
          <p className="mt-2 text-muted-foreground">
            Создай кабинет и начни с бесплатного первого урока.
          </p>
          {!offer?.registrationEnabled ? (
            <p className="mt-6 rounded-xl bg-muted p-4 text-sm">
              Регистрация временно закрыта. Оставь заявку, и наставник поможет начать обучение.
            </p>
          ) : sent ? (
            <div className="mt-6 rounded-xl bg-primary/5 p-5">
              <h2 className="font-semibold">Проверь почту</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Отправили ссылку для подтверждения. После перехода по ней откроется твой кабинет.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-2">
                  <Label htmlFor="first">Имя</Label>
                  <Input
                    id="first"
                    autoComplete="given-name"
                    required
                    maxLength={60}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </label>
                <label className="space-y-2">
                  <Label htmlFor="last">Фамилия</Label>
                  <Input
                    id="last"
                    autoComplete="family-name"
                    maxLength={60}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </label>
              </div>
              <label className="block space-y-2">
                <Label htmlFor="email">Электронная почта</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-2">
                  <Label htmlFor="password">Пароль</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <label className="space-y-2">
                  <Label htmlFor="confirm">Повтори пароль</Label>
                  <Input
                    id="confirm"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                  />
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-[0.8fr_1.2fr]">
                <label className="space-y-2">
                  <Label htmlFor="contactType">Как связаться</Label>
                  <select
                    id="contactType"
                    className="h-10 w-full rounded-md border border-input bg-background px-3"
                    value={contactType}
                    onChange={(e) => setContactType(e.target.value)}
                  >
                    <option value="telegram">Telegram</option>
                    <option value="vk">ВКонтакте</option>
                    <option value="email">Электронная почта</option>
                  </select>
                </label>
                <label className="space-y-2">
                  <Label htmlFor="contact">Контакт</Label>
                  <Input
                    id="contact"
                    required
                    maxLength={200}
                    placeholder={contactType === "telegram" ? "@username" : "Ссылка или адрес"}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                  />
                </label>
              </div>
              <label className="flex items-start gap-3 rounded-xl border border-border p-4 text-sm">
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>
                  Соглашаюсь на обработку персональных данных по{" "}
                  <Link className="text-primary underline" to="/privacy">
                    политике конфиденциальности
                  </Link>
                  .
                </span>
              </label>
              <Button className="w-full" size="lg" disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}Создать аккаунт
              </Button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
