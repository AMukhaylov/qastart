import { useEffect, useRef } from "react";
import { SITE_AUTO_REFRESH_INTERVAL_MS, shouldAutoRefresh } from "@/lib/auto-refresh";

export function useAutoRefresh(
  refresh: () => void | Promise<void>,
  options: { enabled?: boolean; intervalMs?: number } = {},
) {
  const refreshRef = useRef(refresh);
  const enabledRef = useRef(options.enabled ?? true);
  const lastRefreshAtRef = useRef(Date.now());

  refreshRef.current = refresh;
  enabledRef.current = options.enabled ?? true;

  useEffect(() => {
    const intervalMs = options.intervalMs ?? SITE_AUTO_REFRESH_INTERVAL_MS;
    let inFlight = false;
    const runIfDue = () => {
      if (
        !shouldAutoRefresh({
          enabled: enabledRef.current,
          visible: document.visibilityState === "visible",
          inFlight,
          now: Date.now(),
          lastRefreshAt: lastRefreshAtRef.current,
          intervalMs,
        })
      )
        return;

      inFlight = true;
      lastRefreshAtRef.current = Date.now();
      try {
        void Promise.resolve(refreshRef.current())
          .catch(() => undefined)
          .finally(() => {
            inFlight = false;
          });
      } catch {
        inFlight = false;
      }
    };

    const timer = window.setInterval(runIfDue, intervalMs);
    document.addEventListener("visibilitychange", runIfDue);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", runIfDue);
    };
  }, [options.intervalMs]);
}
