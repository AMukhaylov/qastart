export type SiteActivityType = "page_view" | "click";

export function normalizeActivityPath(value: string) {
  try {
    const url = new URL(value, "https://startqa.ru");
    if (url.origin !== "https://startqa.ru" && url.origin !== "https://www.startqa.ru") return null;
    const path = url.pathname.replace(/\/{2,}/g, "/").slice(0, 200);
    return path || "/";
  } catch {
    return null;
  }
}

export function normalizeActivityTarget(value: string) {
  try {
    const url = new URL(value, "https://startqa.ru");
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.origin === "https://startqa.ru" || url.origin === "https://www.startqa.ru")
      return url.pathname.replace(/\/{2,}/g, "/").slice(0, 200) || "/";
    return `${url.origin}${url.pathname}`.slice(0, 300);
  } catch {
    return null;
  }
}

export function normalizeActivityLabel(value: string | null | undefined) {
  if (!value) return null;
  const label = value
    .split("")
    .map((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? " " : character;
    })
    .join("")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
    .replace(/\s+/g, " ")
    .trim();
  return label ? label.slice(0, 120) : null;
}

export function getActivityVisitorId(storage: Pick<Storage, "getItem" | "setItem">) {
  const key = "qastart:site-activity:visitor";
  const existing = storage.getItem(key);
  if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
  const created = crypto.randomUUID();
  storage.setItem(key, created);
  return created;
}
