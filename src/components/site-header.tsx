import { Link } from "@tanstack/react-router";
import { useEffect, useState, type MouseEvent } from "react";
import { Home, LogIn, ShieldCheck } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { NotificationBell } from "@/components/notification-bell";
import { HolidayGarland } from "@/components/holiday-garland";

function scrollToHomeSection(event: MouseEvent<HTMLAnchorElement>, sectionId: string) {
  if (window.location.pathname !== "/") return;
  const section = document.getElementById(sectionId);
  if (!section) return;
  event.preventDefault();
  const hash = `#${sectionId}`;
  if (window.location.hash !== hash) {
    window.history.pushState(null, "", `/${window.location.search}${hash}`);
  }
  section.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function SiteHeader({
  showPublicNavigation = true,
  showLoginButton = false,
  showHomeButton = false,
}: {
  showPublicNavigation?: boolean;
  showLoginButton?: boolean;
  showHomeButton?: boolean;
}) {
  const { user, signOut, isAdmin } = useAuth();
  const [profile, setProfile] = useState<{
    full_name: string | null;
    avatar_url: string | null;
  } | null>(null);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }

    void (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name,avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      setProfile((data ?? null) as { full_name: string | null; avatar_url: string | null } | null);
    })();
  }, [user]);

  const displayName =
    profile?.full_name?.trim() ||
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    user?.email?.split("@")[0] ||
    "Ученик";
  const initial = displayName[0]?.toUpperCase() || "У";

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/65 backdrop-blur-xl">
        <div className="container-page flex h-16 items-center justify-between">
          <BrandLogo />

          {!user && showPublicNavigation && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
              <a
                href="/#how"
                onClick={(event) => scrollToHomeSection(event, "how")}
                className="hover:text-foreground transition-colors"
              >
                Что внутри
              </a>
              <a
                href="/#archie"
                onClick={(event) => scrollToHomeSection(event, "archie")}
                className="hover:text-foreground transition-colors"
              >
                Арчи
              </a>
              <a
                href="/#program"
                onClick={(event) => scrollToHomeSection(event, "program")}
                className="hover:text-foreground transition-colors"
              >
                Маршрут обучения
              </a>
              <a
                href="/#mentor"
                onClick={(event) => scrollToHomeSection(event, "mentor")}
                className="hover:text-foreground transition-colors"
              >
                Наставник
              </a>
              <a
                href="/#register"
                onClick={(event) => scrollToHomeSection(event, "register")}
                className="shrink-0 transition-colors hover:text-foreground"
              >
                Попробовать бесплатно
              </a>
              <a
                href="/#faq"
                onClick={(event) => scrollToHomeSection(event, "faq")}
                className="transition-colors hover:text-foreground"
              >
                FAQ
              </a>
            </nav>
          )}

          <div className="flex items-center gap-2">
            {showHomeButton && (
              <Button asChild variant="ghost" size="sm" className="shrink-0 gap-2">
                <Link to="/">
                  <Home className="h-4 w-4" /> На главную
                </Link>
              </Button>
            )}
            {!user && showPublicNavigation && !showLoginButton && (
              <a
                href="/#register"
                onClick={(event) => scrollToHomeSection(event, "register")}
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:hidden"
              >
                Попробовать бесплатно
              </a>
            )}
            {!user && showLoginButton && (
              <Button asChild variant="hero" size="sm" className="min-w-[104px] shrink-0 gap-2">
                <Link to="/auth">
                  <LogIn className="h-4 w-4" /> Войти
                </Link>
              </Button>
            )}
            {user ? (
              <>
                <NotificationBell />
                {!isAdmin && (
                  <Button asChild variant="ghost" size="sm" className="shrink-0 gap-2">
                    <Link to="/dashboard" aria-label="Вернуться в личный кабинет">
                      <Home className="h-4 w-4" />
                      <span className="hidden sm:inline">В кабинет</span>
                    </Link>
                  </Button>
                )}
                {isAdmin && (
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/admin">
                      <ShieldCheck className="h-4 w-4" /> Админка
                    </Link>
                  </Button>
                )}
                <Link
                  to="/profile"
                  aria-label="Открыть личный профиль"
                  title="Открыть личный профиль"
                  className="inline-flex rounded-full transition hover:ring-4 hover:ring-primary/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
                >
                  <Avatar className="h-9 w-9 cursor-pointer border border-primary/10 bg-primary-soft">
                    {profile?.avatar_url && (
                      <AvatarImage
                        src={profile.avatar_url}
                        alt={displayName}
                        className="object-cover"
                      />
                    )}
                    <AvatarFallback className="bg-primary-soft text-sm font-semibold text-primary">
                      {initial}
                    </AvatarFallback>
                  </Avatar>
                </Link>
                <Button variant="ghost" size="sm" onClick={signOut}>
                  Выйти
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </header>
      <HolidayGarland />
    </>
  );
}
