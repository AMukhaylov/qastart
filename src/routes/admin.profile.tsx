import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { AVATAR_PRESETS, type AvatarPreset } from "@/lib/avatar-presets";
import { cn } from "@/lib/utils";
import { updatePresetAvatarForCurrentUser } from "@/server/profile.functions";
import { useAdminProfile, type AdminProfile } from "@/lib/admin-profile-context";

export const Route = createFileRoute("/admin/profile")({ component: AdminProfilePage });
const DEFAULT_ADMIN_PHOTO = "/mentor-mukhailov.jpg";

function AdminProfilePage() {
  const { user, session } = useAuth();
  const { profile, setProfile } = useAdminProfile();
  const [loading, setLoading] = useState(!profile);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedAvatarId, setSelectedAvatarId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase
      .from("profiles")
      .select("full_name,avatar_url,login")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) toast.error("Не удалось загрузить данные аккаунта");
        else setProfile((data as AdminProfile | null) ?? null);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setProfile, userId]);

  const fullName =
    profile?.full_name?.trim() ||
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    "Артур Мухайлов";
  const [firstName, ...lastParts] = useMemo(
    () => fullName.split(/\s+/).filter(Boolean),
    [fullName],
  );
  const lastName = lastParts.join(" ");
  const initials = `${firstName?.[0] ?? "А"}${lastName?.[0] ?? "М"}`.toUpperCase();
  const selectedPreset = AVATAR_PRESETS.find((preset) => preset.id === selectedAvatarId) ?? null;
  const avatarUrl = profile?.avatar_url || DEFAULT_ADMIN_PHOTO;

  function openAvatarDialog() {
    setSelectedAvatarId(
      AVATAR_PRESETS.find((preset) => preset.imageUrl === profile?.avatar_url)?.id ?? null,
    );
    setDialogOpen(true);
  }

  async function savePreset(preset: AvatarPreset | null) {
    if (!user || !session?.access_token || !preset) return;
    if (profile?.avatar_url === preset.imageUrl) {
      setDialogOpen(false);
      return;
    }
    setSaving(true);
    try {
      const result = await updatePresetAvatarForCurrentUser({
        data: { accessToken: session.access_token, presetId: preset.id },
      });
      setProfile((current) => ({
        full_name: current?.full_name ?? fullName,
        login: current?.login ?? null,
        avatar_url: result.avatar_url,
      }));
      setDialogOpen(false);
      toast.success("Фото профиля обновлено");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить фото");
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(file: File | undefined) {
    if (!file || !session?.access_token) return;
    if (!new Set(["image/png", "image/jpeg"]).has(file.type)) {
      toast.error("Выберите изображение PNG или JPG");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Размер фото не должен превышать 2 МБ");
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.set("avatar", file);
      const response = await fetch("/api/avatar", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: formData,
      });
      const result = (await response.json()) as { avatar_url?: string; error?: string };
      if (!response.ok || !result.avatar_url)
        throw new Error(result.error || "Не удалось загрузить фото");
      setProfile((current) => ({
        full_name: current?.full_name ?? fullName,
        login: current?.login ?? null,
        avatar_url: result.avatar_url!,
      }));
      setDialogOpen(false);
      toast.success("Фото профиля загружено");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось загрузить фото");
    } finally {
      setSaving(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function restoreDefaultPhoto() {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: DEFAULT_ADMIN_PHOTO })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast.error("Не удалось восстановить фото по умолчанию");
      return;
    }
    setProfile((current) => ({
      full_name: current?.full_name ?? fullName,
      login: current?.login ?? null,
      avatar_url: DEFAULT_ADMIN_PHOTO,
    }));
    setDialogOpen(false);
    toast.success("Фото по умолчанию восстановлено");
  }

  async function sendPasswordRecovery() {
    if (!user?.email) {
      toast.error("Для аккаунта не указан адрес электронной почты");
      return;
    }
    setRecoveryBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success(`Ссылка для смены пароля отправлена на ${user.email}`);
    } catch {
      toast.error("Не получилось отправить ссылку. Попробуй позже");
    } finally {
      setRecoveryBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Мой профиль
        </h1>
        <p className="mt-2 text-base text-muted-foreground sm:text-lg">
          Управление личными данными и настройками аккаунта
        </p>
      </div>

      <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] lg:gap-6">
        <section className="min-w-0 rounded-3xl border border-primary/15 bg-card/95 p-5 shadow-[var(--shadow-soft)] sm:p-6">
          <div className="flex flex-col items-center text-center">
            <Avatar className="h-40 w-40 border border-primary/10 bg-primary-soft shadow-[var(--shadow-soft)] sm:h-[168px] sm:w-[168px]">
              <AvatarImage src={avatarUrl} alt={fullName} className="object-cover" />
              <AvatarFallback className="bg-primary-soft text-4xl font-bold text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>
            <h2 className="mt-4 max-w-full break-words font-display text-2xl font-extrabold tracking-tight">
              {fullName}
            </h2>
            <span className="mt-2 inline-flex items-center gap-2 rounded-full bg-primary-soft px-4 py-1.5 text-sm font-bold text-primary">
              <ShieldCheck className="h-4 w-4" /> Администратор
            </span>
            <Button
              type="button"
              variant="outline"
              className="mt-5 w-full gap-2 border-primary text-primary hover:bg-primary/5"
              onClick={openAvatarDialog}
              disabled={loading || saving}
            >
              <Camera className="h-4 w-4" /> Изменить фото
            </Button>
            <p className="mt-3 text-sm text-muted-foreground">
              Загрузи фото или выбери готовый аватар
            </p>
            <button
              type="button"
              className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60"
              onClick={() => void restoreDefaultPhoto()}
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Восстановить фото по умолчанию
            </button>
          </div>
        </section>

        <div className="grid min-w-0 content-start gap-5">
          <section className="min-w-0 rounded-3xl border border-primary/15 bg-card/95 p-5 shadow-[var(--shadow-soft)] sm:p-6">
            <h2 className="font-display text-2xl font-extrabold tracking-tight">Данные аккаунта</h2>
            <dl className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2">
              <AccountField label="Имя" value={firstName || "—"} />
              <AccountField label="Фамилия" value={lastName || "—"} />
              <AccountField label="Логин" value={profile?.login ?? (loading ? "Загрузка…" : "—")} />
              <AccountField label="Электронная почта" value={user?.email ?? "—"} />
              <AccountField label="Роль" value="Администратор" />
            </dl>
          </section>

          <section className="flex min-w-0 flex-col gap-4 rounded-3xl border border-primary/15 bg-card/95 p-5 shadow-[var(--shadow-soft)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <LockKeyhole className="h-7 w-7" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
                  Безопасность
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Смена пароля
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="hero"
              className="w-full shrink-0 gap-2 sm:w-auto"
              onClick={() => void sendPasswordRecovery()}
              disabled={recoveryBusy}
            >
              {recoveryBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LockKeyhole className="h-4 w-4" />
              )}
              {recoveryBusy ? "Отправляем…" : "Изменить пароль"}
            </Button>
          </section>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => !saving && setDialogOpen(open)}>
        <DialogContent className="max-h-[min(90vh,760px)] w-[calc(100vw-2rem)] overflow-y-auto p-5 sm:max-w-lg sm:p-6">
          <DialogHeader>
            <DialogTitle>Изменить фото</DialogTitle>
            <DialogDescription>
              Загрузи своё фото или выбери один из готовых аватаров.
            </DialogDescription>
          </DialogHeader>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg"
            className="sr-only"
            onChange={(event) => void uploadPhoto(event.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            className="gap-2 border-primary text-primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={saving}
          >
            <ImagePlus className="h-4 w-4" /> Загрузить фото (PNG или JPG, до 2 МБ)
          </Button>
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
                  disabled={saving}
                  className={cn(
                    "relative mx-auto flex h-12 w-12 items-center justify-center rounded-full border bg-background p-1 transition hover:-translate-y-0.5 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-70 sm:h-14 sm:w-14",
                    isSelected ? "border-primary ring-2 ring-primary/25" : "border-border",
                  )}
                >
                  <img
                    src={preset.imageUrl}
                    alt=""
                    className="h-full w-full rounded-full object-cover"
                    draggable={false}
                  />
                  {isSelected && (
                    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="hero"
              onClick={() => void savePreset(selectedPreset)}
              disabled={!selectedPreset || saving}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AccountField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-primary/10 bg-background/55 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
      <dt className="shrink-0 text-sm text-muted-foreground sm:w-36">{label}</dt>
      <dd className="min-w-0 break-all text-base font-semibold leading-snug text-foreground">
        {value}
      </dd>
    </div>
  );
}
