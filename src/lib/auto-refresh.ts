export const SITE_AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

export function shouldAutoRefresh(input: {
  enabled: boolean;
  visible: boolean;
  inFlight: boolean;
  now: number;
  lastRefreshAt: number;
  intervalMs?: number;
}) {
  const intervalMs = input.intervalMs ?? SITE_AUTO_REFRESH_INTERVAL_MS;
  return (
    input.enabled &&
    input.visible &&
    !input.inFlight &&
    input.now - input.lastRefreshAt >= intervalMs
  );
}
