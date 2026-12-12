import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  AdminArchiePanelView,
  type AdminArchieTab,
  type ArchieTestTurn,
} from "@/components/admin-archie-panel-view";
import { useAuth } from "@/hooks/use-auth";
import { useAutoRefresh } from "@/hooks/use-auto-refresh";
import { toast } from "sonner";
import {
  getArchieAdminData,
  listArchieProviderModels,
  testArchieLessonAnswer,
  testArchieProviderConnection,
  updateArchieAdminSettings,
  updateArchieMainSettings,
} from "@/server/archie.functions";
import {
  ARCHIE_PROVIDER_DEFAULTS,
  parseArchieModelOptions,
  type ArchieGreetingOption,
  type ArchieModelOption,
  type ArchieProviderId,
} from "@/lib/archie";

type Data = Awaited<ReturnType<typeof getArchieAdminData>>;
type Settings = Data["settings"];

function mainSettingsSnapshot(settings: Settings) {
  return JSON.stringify({
    enabled: settings.enabled,
    name: settings.name,
    subtitle: settings.subtitle,
    firstLessonGreetings: settings.firstLessonGreetings,
    regularLessonGreetings: settings.regularLessonGreetings,
    motivationMessages: settings.motivationMessages,
    systemPrompt: settings.systemPrompt,
    maxMessageLength: settings.maxMessageLength,
    maxHistoryMessages: settings.maxHistoryMessages,
    rateLimitPerMinute: settings.rateLimitPerMinute,
    timeoutMs: settings.timeoutMs,
    quickActionsEnabled: settings.quickActionsEnabled,
  });
}

function providerSettingsSnapshot(settings: Settings) {
  return JSON.stringify({
    provider: settings.provider,
    baseUrl: settings.baseUrl,
    model: settings.model,
  });
}

function cleanGreetingOptions(options: ArchieGreetingOption[]) {
  return options
    .map((option) => ({ ...option, text: option.text.trim() }))
    .filter((option) => option.text)
    .slice(0, 8);
}

function activeGreetingTexts(options: ArchieGreetingOption[]) {
  return cleanGreetingOptions(options)
    .filter((option) => option.enabled)
    .map((option) => option.text);
}

export function AdminArchiePanel() {
  const { session, isAdmin } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [removeApiKey, setRemoveApiKey] = useState(false);
  const [models, setModels] = useState<ArchieModelOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingMain, setSavingMain] = useState(false);
  const [savingProvider, setSavingProvider] = useState(false);
  const [checking, setChecking] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTurns, setTestTurns] = useState<ArchieTestTurn[]>([]);
  const [connectionMessage, setConnectionMessage] = useState("");
  const [connectionOk, setConnectionOk] = useState<boolean | null>(null);
  const [testQuestion, setTestQuestion] = useState("");
  const [testLessonId, setTestLessonId] = useState("");
  const [activeTab, setActiveTab] = useState<AdminArchieTab>("main");

  const load = useCallback(
    async (quiet = false) => {
      if (!session?.access_token) return;
      if (!quiet) setLoading(true);
      try {
        const next = await getArchieAdminData({ data: { accessToken: session.access_token } });
        setData(next);
        setForm(next.settings);
        setTestLessonId((current) => current || next.lessons[0]?.id || "");
      } catch {
        if (!quiet) toast.error("Не удалось загрузить настройки Арчи");
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [session?.access_token],
  );

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  const hasUnsavedSettings =
    form !== null && data !== null && JSON.stringify(form) !== JSON.stringify(data.settings);
  useAutoRefresh(() => load(true), {
    enabled:
      isAdmin &&
      !loading &&
      !hasUnsavedSettings &&
      !apiKey &&
      !removeApiKey &&
      !savingMain &&
      !savingProvider &&
      !checking &&
      !loadingModels &&
      !testing,
  });

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
    setConnectionMessage("");
    setConnectionOk(null);
  }

  async function save() {
    if (!session?.access_token || !form) return;
    setSavingProvider(true);
    try {
      const settings = await updateArchieAdminSettings({
        data: {
          accessToken: session.access_token,
          enabled: data?.settings.enabled ?? form.enabled,
          name: data?.settings.name ?? form.name,
          subtitle: data?.settings.subtitle ?? form.subtitle,
          // Keep legacy fields in sync for already-open browser tabs.
          welcomeMessage:
            cleanGreetingOptions(form.firstLessonGreetings).find((option) => option.enabled)
              ?.text ?? form.welcomeMessage,
          greetingMessages: activeGreetingTexts(form.regularLessonGreetings),
          firstLessonGreetings: cleanGreetingOptions(form.firstLessonGreetings),
          regularLessonGreetings: cleanGreetingOptions(form.regularLessonGreetings),
          motivationMessages: data?.settings.motivationMessages ?? form.motivationMessages,
          systemPrompt: data?.settings.systemPrompt ?? form.systemPrompt,
          maxMessageLength: data?.settings.maxMessageLength ?? form.maxMessageLength,
          maxHistoryMessages: data?.settings.maxHistoryMessages ?? form.maxHistoryMessages,
          rateLimitPerMinute: data?.settings.rateLimitPerMinute ?? form.rateLimitPerMinute,
          timeoutMs: data?.settings.timeoutMs ?? form.timeoutMs,
          quickActionsEnabled: data?.settings.quickActionsEnabled ?? form.quickActionsEnabled,
          provider: form.provider,
          baseUrl: form.baseUrl,
          model: form.model,
          apiKey: apiKey || undefined,
          removeApiKey,
        },
      });
      setForm((current) =>
        current
          ? {
              ...current,
              provider: settings.provider,
              baseUrl: settings.baseUrl,
              model: settings.model,
              apiKeyConfigured: settings.apiKeyConfigured,
              apiKeyMask: settings.apiKeyMask,
              connectionStatus: settings.connectionStatus,
              connectionCheckedAt: settings.connectionCheckedAt,
              connectionError: settings.connectionError,
            }
          : settings,
      );
      setApiKey("");
      setRemoveApiKey(false);
      setData((current) => (current ? { ...current, settings } : current));
      setConnectionMessage("");
      setConnectionOk(null);
      toast.success("Настройки провайдера Арчи сохранены");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить настройки");
    } finally {
      setSavingProvider(false);
    }
  }

  async function saveMainSettings() {
    if (!session?.access_token || !form) return;
    setSavingMain(true);
    try {
      const settings = await updateArchieMainSettings({
        data: {
          accessToken: session.access_token,
          enabled: form.enabled,
          name: form.name,
          subtitle: form.subtitle,
          welcomeMessage:
            cleanGreetingOptions(form.firstLessonGreetings).find((option) => option.enabled)
              ?.text ?? form.welcomeMessage,
          greetingMessages: activeGreetingTexts(form.regularLessonGreetings),
          firstLessonGreetings: cleanGreetingOptions(form.firstLessonGreetings),
          regularLessonGreetings: cleanGreetingOptions(form.regularLessonGreetings),
          motivationMessages: form.motivationMessages,
          systemPrompt: form.systemPrompt,
          maxMessageLength: form.maxMessageLength,
          maxHistoryMessages: form.maxHistoryMessages,
          rateLimitPerMinute: form.rateLimitPerMinute,
          timeoutMs: form.timeoutMs,
          quickActionsEnabled: form.quickActionsEnabled,
        },
      });
      setData((current) => (current ? { ...current, settings } : current));
      setForm((current) =>
        current
          ? {
              ...current,
              enabled: settings.enabled,
              name: settings.name,
              subtitle: settings.subtitle,
              welcomeMessage: settings.welcomeMessage,
              greetingMessages: settings.greetingMessages,
              firstLessonGreetings: settings.firstLessonGreetings,
              regularLessonGreetings: settings.regularLessonGreetings,
              motivationMessages: settings.motivationMessages,
              systemPrompt: settings.systemPrompt,
              maxMessageLength: settings.maxMessageLength,
              maxHistoryMessages: settings.maxHistoryMessages,
              rateLimitPerMinute: settings.rateLimitPerMinute,
              timeoutMs: settings.timeoutMs,
              quickActionsEnabled: settings.quickActionsEnabled,
            }
          : current,
      );
      toast.success("Основные настройки Арчи сохранены");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить основные настройки",
      );
    } finally {
      setSavingMain(false);
    }
  }

  async function fetchModels() {
    if (!session?.access_token || !form) return;
    setLoadingModels(true);
    try {
      let result: ArchieModelOption[];
      if (form.provider === "openrouter") {
        // OpenRouter blocks catalog requests from some server IP ranges. Its
        // model list is public and CORS-enabled, so fetch it from the browser
        // without sending any credentials or other secret data.
        const baseUrl = new URL(form.baseUrl);
        if (baseUrl.protocol !== "https:" || baseUrl.hostname !== "openrouter.ai") {
          throw new Error("Для OpenRouter укажи официальный HTTPS Base URL.");
        }
        const modelsUrl = new URL(`${form.baseUrl.replace(/\/$/, "")}/models`);
        // Archie only uses text chat models. Asking OpenRouter to filter out
        // image/audio/embedding models makes the catalog response smaller and
        // faster to download and render in the admin panel.
        modelsUrl.searchParams.set("output_modalities", "text");
        const response = await fetch(modelsUrl, {
          mode: "cors",
          credentials: "omit",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(data?.settings.timeoutMs ?? 25000),
        });
        if (!response.ok) {
          throw new Error(`OpenRouter не вернул список моделей (HTTP ${response.status}).`);
        }
        result = parseArchieModelOptions("openrouter", await response.json());
      } else {
        result = await listArchieProviderModels({
          data: {
            accessToken: session.access_token,
            provider: form.provider,
            baseUrl: form.baseUrl,
            apiKey: apiKey || undefined,
          },
        });
      }
      setModels(result);
      if (result.length === 0)
        toast.message("Провайдер не вернул список моделей — введи ID вручную.");
      else toast.success(`Загружено моделей: ${result.length}`);
    } catch (error) {
      if (error instanceof TypeError) {
        toast.error("Не удалось подключиться к OpenRouter из браузера", {
          description:
            "Проверь блокировщик рекламы или доступ к openrouter.ai. Пока можно ввести ID модели вручную.",
        });
      } else {
        toast.error(error instanceof Error ? error.message : "Не удалось загрузить модели");
      }
    } finally {
      setLoadingModels(false);
    }
  }

  async function checkConnection() {
    if (!session?.access_token || !form) return;
    setChecking(true);
    try {
      const result = await testArchieProviderConnection({
        data: {
          accessToken: session.access_token,
          provider: form.provider,
          baseUrl: form.baseUrl,
          model: form.model,
          apiKey: apiKey || undefined,
        },
      });
      setConnectionOk(true);
      setConnectionMessage(
        result.persistedStatus
          ? `Работает · проверено ${new Date().toLocaleString("ru-RU")}`
          : "Проверка прошла для текущих данных. Сохрани их, чтобы Арчи начал их использовать.",
      );
      if (result.persistedStatus) {
        const connectionCheckedAt = new Date().toISOString();
        setForm((current) =>
          current
            ? {
                ...current,
                connectionStatus: "connected",
                connectionCheckedAt,
                connectionError: "",
              }
            : current,
        );
        setData((current) =>
          current
            ? {
                ...current,
                settings: {
                  ...current.settings,
                  connectionStatus: "connected",
                  connectionCheckedAt,
                  connectionError: "",
                },
              }
            : current,
        );
      }
      toast.success(`Подключение работает: ${result.provider} · ${result.model}`);
    } catch (error) {
      setConnectionOk(false);
      setConnectionMessage("Не удалось подключиться. Проверь провайдера, модель и API Key.");
      toast.error(error instanceof Error ? error.message : "Не удалось проверить подключение");
    } finally {
      setChecking(false);
    }
  }

  async function testArchie() {
    if (!session?.access_token || !form || !testLessonId || !testQuestion.trim()) return;
    setTesting(true);
    const question = testQuestion.trim();
    const startedAt = performance.now();
    setTestQuestion("");
    const turnIndex = testTurns.length;
    setTestTurns((current) => [
      ...current,
      { question, answer: "", type: "Ожидаем ответ…", durationMs: 0 },
    ]);
    try {
      const result = await testArchieLessonAnswer({
        data: {
          accessToken: session.access_token,
          lessonId: testLessonId,
          message: question,
          provider: form.provider,
          baseUrl: form.baseUrl,
          model: form.model,
          systemPrompt: form.systemPrompt,
          timeoutMs: form.timeoutMs,
          apiKey: apiKey || undefined,
        },
      });
      const durationMs = Math.round(performance.now() - startedAt);
      setTestTurns((current) =>
        current.map((turn, index) =>
          index === turnIndex
            ? {
                question,
                answer: result.answer,
                type: `${result.type} · ${result.provider} · ${result.model}`,
                durationMs,
                inputTokens: result.inputTokens ?? undefined,
                outputTokens: result.outputTokens ?? undefined,
                totalTokens: result.totalTokens ?? undefined,
              }
            : turn,
        ),
      );
    } catch (error) {
      setTestTurns((current) =>
        current.map((turn, index) =>
          index === turnIndex
            ? {
                question,
                answer: error instanceof Error ? error.message : "Не удалось проверить Арчи",
                type: "Ошибка",
                durationMs: Math.round(performance.now() - startedAt),
              }
            : turn,
        ),
      );
    } finally {
      setTesting(false);
    }
  }

  function changeTab(nextTab: AdminArchieTab) {
    if (nextTab === activeTab) return;
    const hasUnsavedChanges = Boolean(
      form &&
      data &&
      (mainSettingsSnapshot(form) !== mainSettingsSnapshot(data.settings) ||
        providerSettingsSnapshot(form) !== providerSettingsSnapshot(data.settings) ||
        apiKey ||
        removeApiKey),
    );
    if (
      hasUnsavedChanges &&
      !window.confirm(
        "Есть несохранённые изменения. Перейти на другую вкладку? Черновик останется в форме.",
      )
    ) {
      return;
    }
    setActiveTab(nextTab);
  }

  function selectProvider(provider: ArchieProviderId) {
    const baseUrl = ARCHIE_PROVIDER_DEFAULTS[provider].baseUrl;
    update("provider", provider);
    update("baseUrl", baseUrl);
    update("model", "");
    setModels([]);
  }

  const mainDirty = Boolean(
    form && data && mainSettingsSnapshot(form) !== mainSettingsSnapshot(data.settings),
  );
  const providerDirty =
    Boolean(
      form && data && providerSettingsSnapshot(form) !== providerSettingsSnapshot(data.settings),
    ) ||
    Boolean(apiKey) ||
    removeApiKey;
  const hasUnsavedChanges = mainDirty || providerDirty;
  const connectionIsStale = providerDirty;

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  if (loading || !form || !data) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" /> Загружаем настройки Арчи…
      </div>
    );
  }

  return (
    <AdminArchiePanelView
      data={data}
      form={form}
      apiKey={apiKey}
      setApiKey={setApiKey}
      removeApiKey={removeApiKey}
      setRemoveApiKey={setRemoveApiKey}
      models={models}
      loadingModels={loadingModels}
      savingMain={savingMain}
      savingProvider={savingProvider}
      checking={checking}
      testing={testing}
      testTurns={testTurns}
      testQuestion={testQuestion}
      setTestQuestion={setTestQuestion}
      testLessonId={testLessonId}
      setTestLessonId={setTestLessonId}
      connectionMessage={connectionMessage}
      connectionOk={connectionOk}
      connectionIsStale={
        providerSettingsSnapshot(form) !== providerSettingsSnapshot(data.settings) ||
        Boolean(apiKey) ||
        removeApiKey
      }
      activeTab={activeTab}
      onChangeTab={changeTab}
      onUpdate={update}
      onReload={() => void load()}
      onSaveMain={() => void saveMainSettings()}
      onSaveProvider={() => void save()}
      onFetchModels={() => void fetchModels()}
      onCheckConnection={() => void checkConnection()}
      onTestArchie={() => void testArchie()}
      onClearTests={() => setTestTurns([])}
    />
  );
}
