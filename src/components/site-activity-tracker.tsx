import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import {
  getActivityVisitorId,
  normalizeActivityLabel,
  normalizeActivityPath,
  normalizeActivityTarget,
  type SiteActivityType,
} from "@/lib/site-activity";
import { recordSiteActivity } from "@/server/site-activity.functions";
import { COOKIE_CONSENT_EVENT, hasOptionalTrackingConsent } from "@/lib/cookie-consent";

export function SiteActivityTracker() {
  const router = useRouter();
  const { session, loading, rolesLoading } = useAuth();
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const lastPathRef = useRef<string | null>(null);

  const record = useCallback(
    (
      eventType: SiteActivityType,
      pagePath: string,
      actionLabel?: string | null,
      targetPath?: string | null,
    ) => {
      if (!hasOptionalTrackingConsent()) return;
      if (!pagePath || pagePath.startsWith("/admin")) return;
      if (eventType === "page_view" && lastPathRef.current === pagePath) return;
      if (eventType === "page_view") lastPathRef.current = pagePath;
      try {
        const visitorId = getActivityVisitorId(window.sessionStorage);
        void recordSiteActivity({
          data: {
            visitorId,
            eventType,
            pagePath,
            actionLabel: normalizeActivityLabel(actionLabel),
            targetPath,
            accessToken: sessionRef.current?.access_token ?? null,
          },
        }).catch(() => undefined);
      } catch {
        // Analytics should never interrupt navigation when browser storage is unavailable.
      }
    },
    [],
  );

  useEffect(() => {
    if (loading || rolesLoading) return;
    const reportCurrentPage = (path: string) => {
      const normalizedPath = normalizeActivityPath(path);
      if (normalizedPath) record("page_view", normalizedPath);
    };

    reportCurrentPage(router.state.location.pathname);
    const unsubscribe = router.subscribe("onResolved", ({ hrefChanged, toLocation }) => {
      if (hrefChanged) reportCurrentPage(toLocation.pathname);
    });
    const handleConsent = (event: Event) => {
      if ((event as CustomEvent<string>).detail === "all")
        reportCurrentPage(router.state.location.pathname);
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, handleConsent);
    return () => {
      unsubscribe();
      window.removeEventListener(COOKIE_CONSENT_EVENT, handleConsent);
    };
  }, [loading, rolesLoading, router, record]);

  useEffect(() => {
    if (loading || rolesLoading) return;
    const handleClick = (event: MouseEvent) => {
      if (window.location.pathname.startsWith("/admin")) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (
        target.closest(
          "input, textarea, select, [contenteditable='true'], [data-analytics-private]",
        )
      )
        return;
      const control = target.closest<HTMLElement>("a, button, [role='button']");
      if (!control) return;
      const pagePath = normalizeActivityPath(window.location.pathname);
      if (!pagePath) return;
      const label = normalizeActivityLabel(
        control.getAttribute("aria-label") ||
          control.getAttribute("title") ||
          control.innerText ||
          control.textContent,
      );
      if (!label) return;
      const href = control instanceof HTMLAnchorElement ? control.href : null;
      record("click", pagePath, label, href ? normalizeActivityTarget(href) : null);
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [loading, rolesLoading, record]);

  useEffect(() => {
    const handleCookieConsentChoice = (event: Event) => {
      const detail = (event as CustomEvent<{ actionLabel?: string }>).detail;
      const pagePath = normalizeActivityPath(window.location.pathname);
      if (pagePath && detail?.actionLabel) record("click", pagePath, detail.actionLabel, null);
    };
    window.addEventListener("qastart:site-activity", handleCookieConsentChoice);
    return () => window.removeEventListener("qastart:site-activity", handleCookieConsentChoice);
  }, [record]);

  return null;
}
