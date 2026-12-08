import { createFileRoute, Link, Outlet, useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import {
  ClipboardCheck,
  BookOpen,
  Users,
  ArrowLeft,
  CalendarDays,
  ChartNoAxesCombined,
  Bot,
  MessageSquareText,
  UserRoundPlus,
  CircleDollarSign,
  ChevronDown,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { AdminDiagnosticsPanel } from "@/components/admin-diagnostics-panel";
import { NotificationBell } from "@/components/notification-bell";
import { HolidayGarland } from "@/components/holiday-garland";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  const adminShellRef = useRef<HTMLDivElement | null>(null);
  const adminHeaderRef = useRef<HTMLElement | null>(null);
  const { user, loading, rolesLoading, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminIndex = location.pathname === "/admin" || location.pathname === "/admin/";

  useEffect(() => {
    if (loading || rolesLoading) return;
    if (location.pathname === "/admin/login") return;
    // The index route chooses between /admin/homework and /admin/login after
    // auth has settled. Letting both routes navigate at once can leave /admin
    // stuck on its transition screen.
    if (isAdminIndex) return;
    if (!user || !isAdmin) navigate({ to: "/admin/login", replace: true });
  }, [user, isAdmin, loading, rolesLoading, isAdminIndex, location.pathname, navigate]);

  useEffect(() => {
    const shell = adminShellRef.current;
    const header = adminHeaderRef.current;
    if (!shell || !header) return;

    const updateHeaderHeight = () => {
      shell.style.setProperty("--admin-header-height", `${header.offsetHeight}px`);
    };

    updateHeaderHeight();
    const observer = new ResizeObserver(updateHeaderHeight);
    observer.observe(header);
    return () => observer.disconnect();
  }, [user, isAdmin, location.pathname]);

  if (location.pathname === "/admin/login" || isAdminIndex) {
    return <Outlet />;
  }

  if (loading || (rolesLoading && !isAdmin)) {
    return (
      <>
        <HolidayGarland />
        <div className="min-h-[calc(100vh-7rem)] flex items-center justify-center text-muted-foreground">
          Загрузка…
        </div>
      </>
    );
  }

  if (!user || !isAdmin) {
    return (
      <>
        <HolidayGarland />
        <div className="min-h-[calc(100vh-7rem)] flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <p>Переходим ко входу…</p>
          <a className="text-primary underline" href="/admin/login">
            Открыть страницу входа
          </a>
        </div>
      </>
    );
  }

  const tabs = [
    { to: "/admin/homework", label: "Проверка ДЗ", icon: ClipboardCheck },
    { to: "/admin/students", label: "Студенты", icon: Users },
    { to: "/admin/archie", label: "Арчи", icon: Bot },
  ] as const;

  const tabGroups = [
    {
      label: "Уроки и встречи",
      icon: BookOpen,
      items: [
        { to: "/admin/lessons", label: "Уроки", icon: BookOpen },
        { to: "/admin/meetings", label: "Встречи", icon: CalendarDays },
      ],
    },
    {
      label: "Аналитика и отзывы",
      icon: ChartNoAxesCombined,
      items: [
        { to: "/admin/analytics", label: "Аналитика", icon: ChartNoAxesCombined },
        { to: "/admin/feedback", label: "Обратная связь", icon: MessageSquareText },
      ],
    },
    {
      label: "Заявки и оплата",
      icon: CircleDollarSign,
      items: [
        { to: "/admin/applications", label: "Заявки", icon: UserRoundPlus },
        { to: "/admin/commerce", label: "Оплаты и курс", icon: CircleDollarSign },
      ],
    },
  ] as const;

  const navLinkClass = (active: boolean) =>
    `flex h-11 items-center gap-2 whitespace-nowrap rounded-md border-b-2 px-3 text-sm font-medium transition-colors ${
      active
        ? "border-primary text-foreground"
        : "border-transparent text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div
      ref={adminShellRef}
      className="min-h-screen bg-[var(--gradient-soft)] [--admin-header-height:7rem]"
    >
      <header
        ref={adminHeaderRef}
        className="border-b border-border bg-background sticky top-0 z-30"
      >
        <div className="container-page h-16 flex items-center justify-between gap-4">
          <BrandLogo subtitle="Админ-панель" admin />
          <div className="flex items-center gap-2">
            <NotificationBell />
            <Button asChild variant="ghost" size="sm">
              <Link to="/dashboard">
                <ArrowLeft className="h-4 w-4" /> В кабинет
              </Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={signOut}>
              Выйти
            </Button>
          </div>
        </div>
        <nav className="container-page flex min-h-12 flex-wrap items-center gap-x-1 gap-y-0.5 py-1">
          {tabs.map((t) => {
            const active = location.pathname.startsWith(t.to);
            return (
              <Link
                key={t.to}
                to={t.to}
                preload="intent"
                preloadDelay={60}
                aria-current={active ? "page" : undefined}
                className={navLinkClass(active)}
              >
                <t.icon className="h-4 w-4" /> {t.label}
              </Link>
            );
          })}
          {tabGroups.map((group) => {
            const active = group.items.some((item) => location.pathname.startsWith(item.to));
            return (
              <DropdownMenu key={group.label}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`${group.label}: открыть разделы`}
                    className={navLinkClass(active)}
                  >
                    <group.icon className="h-4 w-4" />
                    {group.label}
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-52">
                  {group.items.map((item) => {
                    const itemActive = location.pathname.startsWith(item.to);
                    return (
                      <DropdownMenuItem key={item.to} asChild>
                        <Link
                          to={item.to}
                          preload="intent"
                          preloadDelay={60}
                          aria-current={itemActive ? "page" : undefined}
                          className={itemActive ? "bg-accent text-accent-foreground" : undefined}
                        >
                          <item.icon className="h-4 w-4" />
                          {item.label}
                        </Link>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            );
          })}
        </nav>
      </header>
      <HolidayGarland />

      <main className="container-page py-8">
        <Outlet />
      </main>
      <AdminDiagnosticsPanel />
    </div>
  );
}
