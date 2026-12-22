import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Gift,
  Loader2,
  LockKeyhole,
  LogOut,
  Mail,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BrandLogo } from "@/components/brand-logo";
import { HolidayGarland } from "@/components/holiday-garland";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { AVATAR_PRESETS, type AvatarPreset } from "@/lib/avatar-presets";
import { cn } from "@/lib/utils";
import { trackVkGoal, trackVkGoalOnce } from "@/lib/vk-pixel";
import { CoursePaymentDialog, type CoursePaymentStatus } from "@/components/course-payment-dialog";
import {
  getProfileCourseAccess,
  updatePresetAvatarForCurrentUser,
  updateProfileNameForCurrentUser,
} from "@/server/profile.functions";
import { submitStudentPaymentRequest } from "@/server/student-payment.functions";

export const Route = createFileRoute("/profile")({ component: ProfilePage });

type Profile = { full_name: string | null; avatar_url: string | null; login: string };

function ProfilePage() {
  const { user, session, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [fullCourseAccess, setFullCourseAccess] = useState<boolean | null>(null);
  const [courseAccessError, setCourseAccessError] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<CoursePaymentStatus>(null);
  const [coursePriceKopecks, setCoursePriceKopecks] = useState(500000);
  const [courseDiscountKopecks, setCourseDiscountKopecks] = useState(0);
  const [courseTotalKopecks, setCourseTotalKopecks] = useState(500000);
  const [coursePromoCode, setCoursePromoCode] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
  const [selectedAvatarId, setSelectedAvatarId] = useState<string | null>(null);
  const [recoveryEmailBusy, setRecoveryEmailBusy] = useState(false);
  const [firstNameDraft, setFirstNameDraft] = useState("");
  const [lastNameDraft, setLastNameDraft] = useState("");
  const [nameSaving, setNameSaving] = useState(false);

  useEffect(() => {
    if (!loading && !user) void navigate({ to: "/auth" });
  }, [loading, navigate, user]);

  useEffect(() => {
    if (!user || !session?.access_token) return;
    let cancelled = false;
    setProfileLoading(true);
    setCourseAccessError(false);
    void Promise.all([
      supabase
        .from("profiles")
        .select("full_name,avatar_url,login")
        .eq("id", user.id)
        .maybeSingle(),
      getProfileCourseAccess({ data: { accessToken: session.access_token } }),
    ])
      .then(([profileResult, accessResult]) => {
        if (cancelled) return;
        if (profileResult.error) {
          toast.error("Не удалось загрузить профиль");
        } else {
          setProfile(profileResult.data as Profile | null);
        }
        setFullCourseAccess(accessResult.fullCourseAccess);
        setPaymentStatus(accessResult.paymentStatus);
        setCoursePriceKopecks(accessResult.priceKopecks);
        setCourseDiscountKopecks(accessResult.discountKopecks);
        setCourseTotalKopecks(accessResult.totalKopecks);
        setCoursePromoCode(accessResult.promoCode);
        setCourseAccessError(false);
      })
      .catch(() => {
        if (!cancelled) {
          toast.error("Не удалось загрузить данные аккаунта");
          setCourseAccessError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setProfileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.access_token, user]);

  useEffect(() => {
    if (!user?.id || paymentStatus !== "confirmed") return;
    trackVkGoalOnce("course_payment_confirmed", user.id);
  }, [paymentStatus, user?.id]);

  const fullName =
    profile?.full_name?.trim() ||
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    user?.email?.split("@")[0] ||
    "Ученик";
  const [firstName, lastName] = useMemo(() => splitFullName(fullName), [fullName]);
  const initial = fullName[0]?.toUpperCase() ?? "У";
  const accountEmail = user?.email ?? "";
  const recoveryEmail =
    accountEmail && !accountEmail.toLowerCase().endsWith("@students.startqa.local")
      ? accountEmail
      : null;
  const selectedAvatar = AVATAR_PRESETS.find((preset) => preset.id === selectedAvatarId) ?? null;

  useEffect(() => {
    setFirstNameDraft(firstName);
    setLastNameDraft(lastName);
  }, [firstName, lastName]);

  async function saveName() {
    if (!session?.access_token) return;
    setNameSaving(true);
    try {
      const result = await updateProfileNameForCurrentUser({
        data: {
          accessToken: session.access_token,
          firstName: firstNameDraft,
          lastName: lastNameDraft,
        },
      });
      setProfile((current) => (current ? { ...current, full_name: result.full_name } : current));
      toast.success("Личные данные сохранены");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить личные данные");
    } finally {
      setNameSaving(false);
    }
  }

  function openAvatarDialog() {
    const currentPreset = AVATAR_PRESETS.find((preset) => preset.imageUrl === profile?.avatar_url);
    setSelectedAvatarId(currentPreset?.id ?? null);
    setAvatarDialogOpen(true);
  }

  function handleAvatarDialogChange(open: boolean) {
    if (avatarSaving) return;
    if (!open) {
      const currentPreset = AVATAR_PRESETS.find(
        (preset) => preset.imageUrl === profile?.avatar_url,
      );
      setSelectedAvatarId(currentPreset?.id ?? null);
    }
    setAvatarDialogOpen(open);
  }

  async function saveAvatar(preset: AvatarPreset | null) {
    if (!user || !session?.access_token || !preset) return;
    if (profile?.avatar_url === preset.imageUrl) {
      setAvatarDialogOpen(false);
      return;
    }
    setAvatarSaving(true);
    try {
      const result = await updatePresetAvatarForCurrentUser({
        data: { accessToken: session.access_token, presetId: preset.id },
      });
      setProfile((current) => (current ? { ...current, avatar_url: result.avatar_url } : current));
      setAvatarDialogOpen(false);
      toast.success("Аватар обновлён");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось обновить аватар");
    } finally {
      setAvatarSaving(false);
    }
  }

  async function sendPasswordRecovery() {
    if (!recoveryEmail) {
      toast.error("Для аккаунта не настроена смена пароля по email. Напиши наставнику в VK.");
      return;
    }
    setRecoveryEmailBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(recoveryEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success(`Ссылка для смены пароля отправлена на ${recoveryEmail}`);
    } catch {
      toast.error("Не получилось отправить ссылку. Попробуй позже или напиши наставнику в VK.");
    } finally {
      setRecoveryEmailBusy(false);
    }
  }

  async function submitPaymentRequest() {
    if (!session?.access_token || paymentSubmitting || paymentStatus === "awaiting_confirmation")
      return;
    setPaymentSubmitting(true);
    try {
      await submitStudentPaymentRequest({ data: { accessToken: session.access_token } });
      if (user?.id) trackVkGoalOnce("course_payment_requested", user.id);
      if (coursePromoCode) trackVkGoal("promo_order_created");
      setPaymentStatus("awaiting_confirmation");
      setPaymentDialogOpen(false);
      toast.success("Заявка отправлена. Наставник проверит оплату.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отправить заявку");
    } finally {
      setPaymentSubmitting(false);
    }
  }

  if (loading || !user)
    return (
      <div className="min-h-screen bg-[var(--gradient-soft)]">
        <ProfileHeader />
        <HolidayGarland />
        <div className="flex min-h-[calc(100vh-7rem)] items-center justify-center text-muted-foreground">
          Загрузка...
        </div>
      </div>
    );

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--gradient-soft)]">
      <ProfileHeader
        avatarUrl={profile?.avatar_url}
        fullName={fullName}
        initial={initial}
        signOut={() => void signOut()}
      />
      <HolidayGarland />
      <main className="container-page pb-10 pt-5 sm:pt-7">
        <Link
          to="/dashboard"
          className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-base"
        >
          <ArrowLeft className="h-4 w-4" /> Вернуться к урокам
        </Link>
        <div className="mt-3">
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Мой профиль
          </h1>
          <p className="mt-2 text-base text-muted-foreground sm:text-lg">
            Управляй личными данными и настройками аккаунта
          </p>
        </div>

        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(300px,376px)_minmax(0,1fr)] lg:gap-6">
          <div className="grid min-w-0 gap-4">
            <section className="rounded-3xl border border-primary/15 bg-card/95 p-5 shadow-[var(--shadow-soft)] sm:p-6">
              <div className="flex flex-col items-center text-center">
                <Avatar className="h-32 w-32 border border-primary/10 bg-primary-soft shadow-[var(--shadow-soft)] sm:h-[136px] sm:w-[136px]">
                  {profile?.avatar_url && (
                    <AvatarImage src={profile.avatar_url} alt={fullName} className="object-cover" />
                  )}
                  <AvatarFallback className="bg-primary-soft text-4xl font-bold text-primary">
                    {initial}
                  </AvatarFallback>
                </Avatar>
                <h2 className="mt-3 max-w-full break-words font-display text-2xl font-extrabold tracking-tight">
                  {fullName}
                </h2>
                <span className="mt-2 inline-flex items-center rounded-full bg-primary-soft px-4 py-1.5 text-sm font-bold text-primary">
                  Ученик QA Start
                </span>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-5 w-full gap-2 border-primary text-primary hover:bg-primary/5"
                  onClick={openAvatarDialog}
                  disabled={profileLoading || avatarSaving}
                >
                  <Pencil className="h-4 w-4" /> Изменить аватар
                </Button>
              </div>
            </section>

            <section className="rounded-3xl border border-primary/15 bg-card/95 p-5 shadow-[var(--shadow-soft)] sm:p-6">
              <h2 className="font-display text-2xl font-extrabold tracking-tight">
                Доступ к курсу
              </h2>
              {fullCourseAccess === true ? (
                <>
                  <span className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-5 w-5" /> Полный доступ
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                    Тебе открыт полный курс QA Start. Продолжай обучение в удобном темпе.
                  </p>
                </>
              ) : fullCourseAccess === false ? (
                <>
                  <span className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary-soft px-3.5 py-2 text-sm font-bold text-primary">
                    <Gift className="h-5 w-5" /> Бесплатный доступ
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                    Познакомься с курсом бесплатно
                  </p>
                  <Button
                    type="button"
                    variant="hero"
                    className="mt-4 w-full"
                    onClick={() => setPaymentDialogOpen(true)}
                    disabled={profileLoading || courseAccessError}
                  >
                    Подробнее о курсе
                  </Button>
                </>
              ) : null}
              {fullCourseAccess === null && (
                <span className="mt-3 block text-xs text-muted-foreground">
                  {courseAccessError
                    ? "Не удалось проверить статус доступа"
                    : "Проверяем статус доступа…"}
                </span>
              )}
            </section>
          </div>

          <div className="grid min-w-0 gap-4">
            <section className="rounded-3xl border border-primary/15 bg-card/95 p-5 shadow-[var(--shadow-soft)] sm:p-6">
              <h2 className="font-display text-2xl font-extrabold tracking-tight">Личные данные</h2>
              <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm text-muted-foreground">
                  Имя
                  <input
                    value={firstNameDraft}
                    onChange={(event) => setFirstNameDraft(event.target.value)}
                    maxLength={80}
                    className="h-11 rounded-xl border border-input bg-background px-3 text-base text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
                <label className="grid gap-1.5 text-sm text-muted-foreground">
                  Фамилия
                  <input
                    value={lastNameDraft}
                    onChange={(event) => setLastNameDraft(event.target.value)}
                    maxLength={80}
                    placeholder="Можно заполнить позже"
                    className="h-11 rounded-xl border border-input bg-background px-3 text-base text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
                <Button
                  type="button"
                  variant="hero"
                  className="w-full sm:col-span-2 sm:w-fit"
                  onClick={() => void saveName()}
                  disabled={nameSaving || !firstNameDraft.trim()}
                >
                  {nameSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Сохранить имя и фамилию
                </Button>
              </div>
              <dl className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
                <DataRow
                  label="Логин"
                  value={profile?.login ?? (profileLoading ? "Загрузка…" : "Не указан")}
                  mono
                />
                <DataRow label="Электронная почта" value={accountEmail || "Не указана"} />
              </dl>
            </section>

            <ActionCard
              icon={<LockKeyhole className="h-6 w-6" />}
              title="Безопасность"
              description={
                recoveryEmail
                  ? "Для смены пароля отправим ссылку на твою почту"
                  : "Для аккаунта не настроена смена пароля по email. Напиши наставнику в VK."
              }
              buttonLabel={recoveryEmailBusy ? "Отправляем…" : "Сменить пароль"}
              buttonIcon={recoveryEmailBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              onClick={() => void sendPasswordRecovery()}
              disabled={recoveryEmailBusy}
            />
          </div>
        </div>
      </main>

      <CoursePaymentDialog
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        studentName={fullName}
        priceKopecks={coursePriceKopecks}
        discountKopecks={courseDiscountKopecks}
        totalKopecks={courseTotalKopecks}
        promoCode={coursePromoCode}
        paymentStatus={paymentStatus}
        paymentConfirmed={paymentStatus === "confirmed" || fullCourseAccess === true}
        submitting={paymentSubmitting}
        onSubmitPayment={() => void submitPaymentRequest()}
        onReturnToDashboard={() => void navigate({ to: "/dashboard" })}
      />

      <Dialog open={avatarDialogOpen} onOpenChange={handleAvatarDialogChange}>
        <DialogContent className="max-h-[min(90vh,760px)] w-[calc(100vw-2rem)] overflow-y-auto p-5 sm:max-w-lg sm:p-6">
          <DialogHeader>
            <DialogTitle>Изменить аватар</DialogTitle>
            <DialogDescription>Выбери аватар и сохрани изменения.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-5 gap-2.5 py-1 sm:grid-cols-6 sm:gap-3">
            {AVATAR_PRESETS.map((preset) => {
              const isSelected = selectedAvatarId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-label={preset.label}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedAvatarId(preset.id)}
                  disabled={avatarSaving}
                  className={cn(
                    "mx-auto flex h-12 w-12 items-center justify-center rounded-full border bg-background p-1 transition hover:-translate-y-0.5 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-70 sm:h-14 sm:w-14",
                    isSelected ? "border-primary ring-2 ring-primary/25" : "border-border",
                  )}
                >
                  <img
                    src={preset.imageUrl}
                    alt=""
                    className="h-full w-full rounded-full object-cover"
                    draggable={false}
                  />
                </button>
              );
            })}
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleAvatarDialogChange(false)}
              disabled={avatarSaving}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="hero"
              onClick={() => void saveAvatar(selectedAvatar)}
              disabled={!selectedAvatar || avatarSaving}
            >
              {avatarSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProfileHeader({
  avatarUrl,
  fullName,
  initial,
  signOut,
}: {
  avatarUrl?: string | null;
  fullName?: string;
  initial?: string;
  signOut?: () => void;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/50 bg-background/70 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <BrandLogo />
        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
          <Avatar className="h-9 w-9 border border-primary/10 bg-primary-soft">
            {avatarUrl && (
              <AvatarImage src={avatarUrl} alt={fullName ?? "Аватар"} className="object-cover" />
            )}
            <AvatarFallback className="bg-primary-soft text-sm font-semibold text-primary">
              {initial ?? "У"}
            </AvatarFallback>
          </Avatar>
          <span className="hidden h-8 w-px bg-border sm:block" aria-hidden="true" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={signOut}
            className="gap-2 px-2 sm:px-3"
          >
            <LogOut className="h-4 w-4" /> <span>Выйти</span>
          </Button>
        </div>
      </div>
    </header>
  );
}

function DataRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0 rounded-2xl border border-primary/10 bg-background/55 px-4 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "mt-1 break-words text-base font-semibold leading-snug sm:text-lg",
          mono && "font-mono text-sm sm:text-base",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function ActionCard({
  icon,
  title,
  description,
  buttonLabel,
  buttonIcon,
  onClick,
  link,
  disabled,
  outline = false,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  buttonLabel: string;
  buttonIcon?: ReactNode;
  onClick?: () => void;
  link?: string;
  disabled?: boolean;
  outline?: boolean;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-3xl border border-primary/15 bg-card/95 p-5 shadow-[var(--shadow-soft)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary sm:h-14 sm:w-14">
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
            {title}
          </h2>
          <p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground sm:text-base">
            {description}
          </p>
        </div>
      </div>
      {link ? (
        <Button
          asChild
          variant={outline ? "outline" : "hero"}
          className={cn(
            "w-full shrink-0 gap-2 sm:w-auto",
            outline && "border-primary text-primary",
          )}
        >
          <a href={link} target="_blank" rel="noopener noreferrer">
            {buttonIcon} {buttonLabel}
          </a>
        </Button>
      ) : (
        <Button
          type="button"
          variant={outline ? "outline" : "hero"}
          className={cn(
            "w-full shrink-0 gap-2 sm:w-auto",
            outline && "border-primary text-primary",
          )}
          onClick={onClick}
          disabled={disabled}
        >
          {buttonIcon} {buttonLabel}
        </Button>
      )}
    </section>
  );
}

function splitFullName(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return [parts[0] ?? "", parts.slice(1).join(" ")];
}
