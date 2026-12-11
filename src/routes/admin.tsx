import { createFileRoute, Link, Outlet, useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Bot,
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  UserRoundPlus,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { useAuth } from "@/hooks/use-auth";
import { AdminDiagnosticsPanel } from "@/components/admin-diagnostics-panel";
import { NotificationBell } from "@/components/notification-bell";
import { HolidayGarland } from "@/components/holiday-garland";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

const navigationGroups = [
  {
    label: "Обучение",
    items: [
      { to: "/admin/homework", label: "Проверка ДЗ", icon: ClipboardCheck },
      { to: "/admin/students", label: "Студенты", icon: Users },
      { to: "/admin/lessons", label: "Уроки", icon: BookOpen },
      { to: "/admin/meetings", label: "Встречи", icon: CalendarDays },
      { to: "/admin/archie", label: "Арчи", icon: Bot },
    ],
  },
  {
    label: "Аналитика",
    items: [
      { to: "/admin/analytics", label: "Аналитика", icon: BarChart3 },
      { to: "/admin/feedback", label: "Обратная связь", icon: MessageSquareText },
    ],
  },
  {
    label: "Управление",
    items: [
      { to: "/admin/applications", label: "Заявки", icon: UserRoundPlus },
      { to: "/admin/commerce", label: "Оплаты и курс", icon: CircleDollarSign },
    ],
  },
] as const;

function AdminNavigation({
  pathname,
  onNavigate,
  collapsed = false,
}: {
  pathname: string;
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const { signOut } = useAuth();
  return (
    <div className="flex h-full min-h-0 flex-col bg-background/95">
      <div className={`border-b border-border py-5 ${collapsed ? "px-2" : "px-5"}`}>
        <BrandLogo
          subtitle="Админ-панель"
          admin
          className={collapsed ? "justify-center [&>div]:hidden" : undefined}
        />
      </div>
      <nav
        aria-label="Разделы админ-панели"
        className={`min-h-0 flex-1 space-y-6 overflow-y-auto py-5 ${collapsed ? "px-2" : "px-3"}`}
      >
        {navigationGroups.map((group) => (
          <section key={group.label}>
            <h2
              className={`px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground ${collapsed ? "sr-only" : ""}`}
            >
              {group.label}
            </h2>
            <ul className="mt-2 space-y-1">
              {group.items.map((item) => {
                const active = pathname.startsWith(item.to);
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      preload="intent"
                      preloadDelay={60}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`flex min-h-11 items-center gap-3 rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${collapsed ? "justify-center px-2" : "px-3"} ${
                        active
                          ? "bg-primary-soft text-primary"
                          : "text-foreground/80 hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span className={collapsed ? "sr-only" : ""}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
      <div className={`space-y-1 border-t border-border ${collapsed ? "p-2" : "p-3"}`}>
        <Link
          to="/dashboard"
          onClick={onNavigate}
          title={collapsed ? "В кабинет" : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground ${collapsed ? "justify-center px-2" : "px-3"}`}
        >
          <ArrowLeft className="h-5 w-5 shrink-0" />
          <span className={collapsed ? "sr-only" : ""}>В кабинет</span>
        </Link>
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            void signOut();
          }}
          title={collapsed ? "Выйти" : undefined}
          className={`flex min-h-11 w-full items-center gap-3 rounded-xl text-left text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground ${collapsed ? "justify-center px-2" : "px-3"}`}
        >
          <LogOut className="h-5 w-5 shrink-0" />
          <span className={collapsed ? "sr-only" : ""}>Выйти</span>
        </button>
      </div>
    </div>
  );
}

function AdminLayout() {
  const adminShellRef = useRef<HTMLDivElement | null>(null);
  const adminHeaderRef = useRef<HTMLElement | null>(null);
  const { user, loading, rolesLoading, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const isAdminIndex = location.pathname === "/admin" || location.pathname === "/admin/";

  useEffect(() => {
    if (loading || rolesLoading) return;
    if (location.pathname === "/admin/login") return;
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

  useEffect(() => setMobileMenuOpen(false), [location.pathname]);

  if (location.pathname === "/admin/login" || isAdminIndex) return <Outlet />;

  if (loading || (rolesLoading && !isAdmin)) {
    return (
      <>
        <HolidayGarland />
        <div className="flex min-h-[calc(100vh-7rem)] items-center justify-center text-muted-foreground">
          Загрузка…
        </div>
      </>
    );
  }

  if (!user || !isAdmin) {
    return (
      <>
        <HolidayGarland />
        <div className="flex min-h-[calc(100vh-7rem)] flex-col items-center justify-center gap-3 text-muted-foreground">
          <p>Переходим ко входу…</p>
          <a className="text-primary underline" href="/admin/login">
            Открыть страницу входа
          </a>
        </div>
      </>
    );
  }

  const currentLabel = navigationGroups.reduce<string | undefined>(
    (label, group) =>
      label ?? group.items.find((item) => location.pathname.startsWith(item.to))?.label,
    undefined,
  );

  return (
    <div
      ref={adminShellRef}
      className="min-h-screen w-full bg-[var(--gradient-soft)] [--admin-header-height:4rem]"
    >
      <div
        className={`grid min-h-screen min-w-0 ${sidebarCollapsed ? "lg:grid-cols-[4.5rem_minmax(0,1fr)]" : "lg:grid-cols-[16rem_minmax(0,1fr)]"}`}
      >
        <aside
          className={`sticky top-0 z-40 hidden h-screen min-h-0 border-r border-border/80 bg-background/95 shadow-[var(--shadow-soft)] backdrop-blur lg:flex lg:flex-col ${sidebarCollapsed ? "w-[4.5rem]" : "w-64"}`}
        >
          <AdminNavigation pathname={location.pathname} collapsed={sidebarCollapsed} />
        </aside>

        <div className="min-w-0">
          <header
            ref={adminHeaderRef}
            className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur"
          >
            <div className="flex h-16 min-w-0 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                  <SheetTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="shrink-0 lg:hidden"
                      aria-label="Открыть меню"
                    >
                      <Menu className="h-5 w-5" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[min(20rem,85vw)] p-0">
                    <SheetTitle className="sr-only">Меню админ-панели</SheetTitle>
                    <AdminNavigation
                      pathname={location.pathname}
                      onNavigate={() => setMobileMenuOpen(false)}
                    />
                  </SheetContent>
                </Sheet>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="hidden shrink-0 lg:inline-flex"
                  aria-label={sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
                  title={sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
                  onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-5 w-5" />
                  ) : (
                    <PanelLeftClose className="h-5 w-5" />
                  )}
                </Button>
                <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
                  <span className="shrink-0 text-muted-foreground">Админ-панель</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="truncate font-semibold text-foreground">
                    {currentLabel ?? "Главная"}
                  </span>
                </div>
                <BrandLogo className="min-w-0 sm:hidden" subtitle="Админ-панель" admin />
              </div>
              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <NotificationBell />
                <div className="hidden h-8 w-px bg-border sm:block" />
                <div className="hidden items-center gap-2 text-sm font-medium sm:flex">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-primary">
                    <Users className="h-4 w-4" />
                  </span>
                  <span>Администратор</span>
                </div>
              </div>
            </div>
          </header>
          <HolidayGarland />

          <main className="min-w-0 space-y-6 px-4 py-6 sm:px-6 md:py-8 lg:px-8">
            <Outlet />
          </main>
        </div>
      </div>
      <AdminDiagnosticsPanel />
    </div>
  );
}
