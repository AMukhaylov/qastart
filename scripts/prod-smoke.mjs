import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const env = loadEnvFile();
const baseUrl = stripTrailingSlash(
  process.env.SMOKE_BASE_URL ?? env.SMOKE_BASE_URL ?? "https://startqa.ru",
);
const publishableKey =
  process.env.SMOKE_SUPABASE_PUBLISHABLE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  process.env.SUPABASE_PUBLISHABLE_KEY ??
  env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  env.SUPABASE_PUBLISHABLE_KEY;
const serviceRoleKey =
  process.env.SMOKE_SUPABASE_SERVICE_ROLE_KEY ??
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  env.SUPABASE_SERVICE_ROLE_KEY;
const expectedBrowserSupabaseUrl =
  process.env.SMOKE_EXPECTED_BROWSER_SUPABASE_URL ?? "https://bhvbydcddoxjfpcschzw.supabase.co";
const browserSupabaseUrl = stripTrailingSlash(
  process.env.SMOKE_SUPABASE_URL ?? expectedBrowserSupabaseUrl,
);
const oldSupabaseRefs = ["utrimncqlzfbvocvednd"];

const checks = [
  ["Главная", () => expectHtml("/")],
  ["Free Lesson", expectFreeLessonPage],
  ["Изображение Free Lesson", () => expectAsset("/images/free-lesson-hero-v2.png", "image/png")],
  ["Удалённая страница /home", () => expectStatus("/home", 404)],
  ["Вход", () => expectHtml("/auth")],
  ["Админ-вход", () => expectHtml("/admin/login")],
  ["Удалённый раздел заявок", () => expectRedirect("/admin/applications", "/admin/students")],
  ["Удалённый OAuth callback", () => expectStatus("/auth/callback", 404)],
  ["Удалённые приглашения", () => expectStatus("/admin/invites", 404)],
  ["Политика", () => expectHtml("/privacy")],
  ["Оферта", () => expectHtml("/offer")],
  ["Контакты", () => expectHtml("/contacts")],
  ["Фронтовый Supabase URL", () => expectClientBundleConfig()],
  ["Supabase Auth direct", () => expectSupabase("/auth/v1/settings", [200])],
  ["Supabase write RPC CORS", expectAdminRpcCors],
  [
    "Supabase REST direct",
    () => expectSupabase("/rest/v1/lessons?select=id&limit=1", [200, 401, 403]),
  ],
  ["Storage bucket для вложений", () => expectStorageBucket("homework-attachments")],
];

let failed = false;

for (const [name, run] of checks) {
  try {
    const result = await run();
    console.log(`OK ${name}: ${result}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${name}: ${error.message}`);
  }
}

if (failed) process.exit(1);

async function expectHtml(path) {
  const response = await fetchHtmlWithStartupRetry(`${baseUrl}${path}`);
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  if (!/text\/html/i.test(response.headers.get("content-type") ?? "")) {
    throw new Error(`ожидался HTML, получен ${response.headers.get("content-type") ?? "unknown"}`);
  }

  if (!text.includes("<!DOCTYPE html>") && !text.includes("<html")) {
    throw new Error("ответ не похож на HTML-страницу");
  }

  return `HTTP ${response.status}`;
}

async function expectFreeLessonPage() {
  const response = await fetchHtmlWithStartupRetry(`${baseUrl}/free-lesson`);
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (!text.includes("free-lesson-hero-v2.png")) throw new Error("не найден новый баннер урока");
  if (text.includes("Бесплатный открытый урок")) throw new Error("найден удалённый бейдж урока");
  if (!text.includes("Привет! 👋 Я Арчи, твой ИИ-помощник."))
    throw new Error("не найдено приветствие виджета Арчи");
  return `HTTP ${response.status}`;
}

async function expectAsset(path, expectedContentType) {
  const response = await fetchWithTimeout(`${baseUrl}${path}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes(expectedContentType)) {
    throw new Error(`ожидался ${expectedContentType}, получен ${contentType || "unknown"}`);
  }
  return `HTTP ${response.status}`;
}

async function fetchHtmlWithStartupRetry(url) {
  const transientStatuses = new Set([502, 503, 504]);
  let response;

  // PM2 can briefly restart the SSR process while nginx is already accepting
  // traffic. Retry only transient gateway errors; persistent failures still
  // fail the smoke and trigger the deploy rollback.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    response = await fetchWithTimeout(url);
    if (!transientStatuses.has(response.status) || attempt === 5) return response;
    await response.arrayBuffer();
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  return response;
}

async function expectStatus(path, expectedStatus) {
  const response = await fetchWithTimeout(`${baseUrl}${path}`);
  await response.arrayBuffer();

  if (response.status !== expectedStatus) {
    throw new Error(`ожидался HTTP ${expectedStatus}, получен HTTP ${response.status}`);
  }

  return `HTTP ${response.status}`;
}

async function expectRedirect(path, expectedPath) {
  const response = await fetchWithTimeout(`${baseUrl}${path}`, { redirect: "manual" });
  await response.arrayBuffer();
  const locationHeader = response.headers.get("location");
  const location = locationHeader ? new URL(locationHeader, baseUrl) : null;

  if (![301, 302, 303, 307, 308].includes(response.status) || location?.pathname !== expectedPath) {
    throw new Error(
      `ожидался redirect на ${expectedPath}, получен HTTP ${response.status} ${location?.pathname ?? ""}`,
    );
  }

  return `HTTP ${response.status} → ${location.pathname}`;
}

async function expectSupabase(path, okStatuses) {
  if (!publishableKey) {
    throw new Error("не найден SUPABASE_PUBLISHABLE_KEY или VITE_SUPABASE_PUBLISHABLE_KEY");
  }

  const response = await fetchWithTimeout(`${browserSupabaseUrl}${path}`, {
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
    },
  });

  await response.arrayBuffer();

  if (!okStatuses.includes(response.status)) {
    throw new Error(`HTTP ${response.status}`);
  }

  return `HTTP ${response.status}`;
}

async function expectAdminRpcCors() {
  const response = await fetchWithTimeout(
    `${browserSupabaseUrl}/rest/v1/rpc/admin_save_lesson_package`,
    {
      method: "OPTIONS",
      headers: {
        Origin: baseUrl,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,apikey,content-type,x-client-info",
      },
    },
  );
  await response.arrayBuffer();
  const allowOrigin = response.headers.get("access-control-allow-origin") ?? "";
  if (!response.ok || !(allowOrigin === "*" || allowOrigin === baseUrl)) {
    throw new Error(`CORS preflight HTTP ${response.status}, ACAO ${allowOrigin || "missing"}`);
  }
  return `HTTP ${response.status}`;
}

async function expectStorageBucket(bucketId) {
  if (!serviceRoleKey) {
    return "SKIP: не найден SUPABASE_SERVICE_ROLE_KEY";
  }

  const response = await fetchWithTimeout(`${browserSupabaseUrl}/storage/v1/bucket/${bucketId}`, {
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
  });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${text.slice(0, 160)}`);
  }

  const bucket = JSON.parse(text);
  if (bucket.id !== bucketId) throw new Error(`не тот bucket: ${bucket.id ?? "unknown"}`);
  if (bucket.public !== false) throw new Error("bucket должен быть приватным");

  return `HTTP ${response.status}`;
}

async function expectClientBundleConfig() {
  const assetsDir = join(process.cwd(), "dist", "client", "assets");
  if (!existsSync(assetsDir)) throw new Error("не найдена папка dist/client/assets");
  const bundles = readdirSync(assetsDir).filter((file) => file.endsWith(".js"));
  if (bundles.length === 0) throw new Error("не найдены client JS bundles");

  const combined = bundles.map((file) => readFileSync(join(assetsDir, file), "utf8")).join("\n");

  if (!combined.includes(expectedBrowserSupabaseUrl)) {
    throw new Error(`в client bundle не найден ${expectedBrowserSupabaseUrl}`);
  }

  for (const ref of oldSupabaseRefs) {
    if (combined.includes(ref)) {
      throw new Error(`в client bundle остался старый Supabase ref ${ref}`);
    }
  }

  return expectedBrowserSupabaseUrl;
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 15_000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error.name === "AbortError") throw new Error(`таймаут ${timeoutMs / 1000} секунд`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function loadEnvFile() {
  if (!existsSync(".env")) return {};

  const values = {};
  const source = readFileSync(".env", "utf8");

  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(trimmed);
    if (!match) continue;

    const [, key, rawValue] = match;
    values[key] = rawValue.trim().replace(/^["']|["']$/g, "");
  }

  return values;
}

function stripTrailingSlash(value) {
  return value.replace(/\/+$/, "");
}
