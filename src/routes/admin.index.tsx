import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { HolidayGarland } from "@/components/holiday-garland";

export const Route = createFileRoute("/admin/")({
  component: AdminIndexRedirect,
});

function AdminIndexRedirect() {
  const { user, loading, rolesLoading, isAdmin } = useAuth();

  if (loading || rolesLoading) {
    return (
      <>
        <HolidayGarland />
        <div className="min-h-[calc(100vh-7rem)] flex items-center justify-center text-muted-foreground">
          Проверяем доступ…
        </div>
      </>
    );
  }

  const destination = user && isAdmin ? "/admin/homework" : "/admin/login";
  const label = destination === "/admin/login" ? "Открыть страницу входа" : "Открыть проверку ДЗ";

  return (
    <>
      <HolidayGarland />
      <Navigate to={destination} replace />
      <div className="min-h-[calc(100vh-7rem)] flex items-center justify-center text-muted-foreground">
        <a className="text-primary underline" href={destination}>
          {label}
        </a>
      </div>
    </>
  );
}
