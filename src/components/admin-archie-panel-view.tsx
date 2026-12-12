import { useState, type Dispatch, type SetStateAction } from "react";
import {
  Activity,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock3,
  FlaskConical,
  Layers,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import archieIdle from "@/assets/archie-idle-256.png";
import {
  ARCHIE_MOTIVATION_MESSAGE_LABELS,
  type ArchieGreetingOption,
  type ArchieModelOption,
} from "@/lib/archie";
import { getArchieAdminData } from "@/server/archie.functions";

type Data = Awaited<ReturnType<typeof getArchieAdminData>>;
type Settings = Data["settings"];
type MessageSelection = "firstLesson" | "regularLessons" | keyof Settings["motivationMessages"];

export type AdminArchieTab = "main" | "messages" | "provider" | "stats" | "testing";
export type ArchieTestTurn = {
  question: string;
  answer: string;
  type: string;
  durationMs: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};

type Props = {
  data: Data;
  form: Settings;
  apiKey: string;
  setApiKey: Dispatch<SetStateAction<string>>;
  removeApiKey: boolean;
  setRemoveApiKey: Dispatch<SetStateAction<boolean>>;
  models: ArchieModelOption[];
  loadingModels: boolean;
  savingMain: boolean;
  savingProvider: boolean;
  checking: boolean;
  testing: boolean;
  testTurns: ArchieTestTurn[];
  testQuestion: string;
  setTestQuestion: Dispatch<SetStateAction<string>>;
  testLessonId: string;
  setTestLessonId: Dispatch<SetStateAction<string>>;
  connectionMessage: string;
  connectionOk: boolean | null;
  connectionIsStale: boolean;
  activeTab: AdminArchieTab;
  onChangeTab: (tab: AdminArchieTab) => void;
  onUpdate: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  onReload: () => void;
  onSaveMain: () => void;
  onSaveProvider: () => void;
  onFetchModels: () => void;
  onCheckConnection: () => void;
  onTestArchie: () => void;
  onClearTests: () => void;
};

const inputClass = "mt-1.5";

function Metric({
  icon: Icon,
  label,
  value,
  tone = "primary",
}: {
  icon: typeof Bot;
  label: string;
  value: string | number;
  tone?: "primary" | "green" | "amber" | "red";
}) {
  const toneClass = {
    primary: "bg-primary-soft text-primary",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-rose-50 text-rose-700",
  }[tone];
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4">
      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${toneClass}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-xs text-muted-foreground sm:text-sm">{label}</p>
        <p className="truncate text-base font-bold sm:text-lg">{value}</p>
      </div>
    </div>
  );
}

function GreetingEditor({
  title,
  description,
  options,
  onChange,
}: {
  title: string;
  description: string;
  options: ArchieGreetingOption[];
  onChange: (options: ArchieGreetingOption[]) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {options.map((option, index) => (
        <div
          key={`${title}-${index}`}
          className="rounded-xl border border-border bg-background p-3"
        >
          <div className="flex min-w-0 items-start gap-2">
            <input
              type="checkbox"
              checked={option.enabled}
              onChange={(event) =>
                onChange(
                  options.map((current, currentIndex) =>
                    currentIndex === index
                      ? { ...current, enabled: event.target.checked }
                      : current,
                  ),
                )
              }
              aria-label={`Использовать вариант ${index + 1}: ${title}`}
              className="mt-3 h-4 w-4 shrink-0 accent-primary"
            />
            <Textarea
              rows={2}
              maxLength={240}
              value={option.text}
              aria-label={`Текст варианта ${index + 1}: ${title}`}
              onChange={(event) =>
                onChange(
                  options.map((current, currentIndex) =>
                    currentIndex === index ? { ...current, text: event.target.value } : current,
                  ),
                )
              }
              className="min-w-0 resize-y"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 text-muted-foreground hover:text-destructive"
              aria-label={`Удалить вариант ${index + 1}: ${title}`}
              onClick={() => onChange(options.filter((_, currentIndex) => currentIndex !== index))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <p className="mt-1 text-right text-xs text-muted-foreground">
            {option.text.length} / 240
          </p>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={options.length >= 8}
        onClick={() => onChange([...options, { text: "", enabled: true }])}
      >
        <Plus className="h-4 w-4" /> Добавить вариант
      </Button>
      <p className="text-xs text-muted-foreground">
        До 8 активных или отключённых вариантов, не более 240 символов каждый.
      </p>
    </div>
  );
}

export function AdminArchiePanelView(props: Props) {
  const {
    data,
    form,
    apiKey,
    setApiKey,
    removeApiKey,
    setRemoveApiKey,
    models,
    loadingModels,
    savingMain,
    savingProvider,
    checking,
    testing,
    testTurns,
    testQuestion,
    setTestQuestion,
    testLessonId,
    setTestLessonId,
    connectionMessage,
    connectionOk,
    connectionIsStale,
    activeTab,
    onChangeTab,
    onUpdate,
    onReload,
    onSaveMain,
    onSaveProvider,
    onFetchModels,
    onCheckConnection,
    onTestArchie,
    onClearTests,
  } = props;
  const [selectedMessage, setSelectedMessage] = useState<MessageSelection>("firstLesson");
  const mainDirty =
    JSON.stringify({
      enabled: form.enabled,
      name: form.name,
      subtitle: form.subtitle,
      firstLessonGreetings: form.firstLessonGreetings,
      regularLessonGreetings: form.regularLessonGreetings,
      motivationMessages: form.motivationMessages,
      systemPrompt: form.systemPrompt,
      maxMessageLength: form.maxMessageLength,
      maxHistoryMessages: form.maxHistoryMessages,
      rateLimitPerMinute: form.rateLimitPerMinute,
      timeoutMs: form.timeoutMs,
      quickActionsEnabled: form.quickActionsEnabled,
    }) !==
    JSON.stringify({
      enabled: data.settings.enabled,
      name: data.settings.name,
      subtitle: data.settings.subtitle,
      firstLessonGreetings: data.settings.firstLessonGreetings,
      regularLessonGreetings: data.settings.regularLessonGreetings,
      motivationMessages: data.settings.motivationMessages,
      systemPrompt: data.settings.systemPrompt,
      maxMessageLength: data.settings.maxMessageLength,
      maxHistoryMessages: data.settings.maxHistoryMessages,
      rateLimitPerMinute: data.settings.rateLimitPerMinute,
      timeoutMs: data.settings.timeoutMs,
      quickActionsEnabled: data.settings.quickActionsEnabled,
    });
  const providerDirty =
    form.provider !== data.settings.provider ||
    form.baseUrl !== data.settings.baseUrl ||
    form.model !== data.settings.model ||
    Boolean(apiKey) ||
    removeApiKey;
  const previewMessage =
    selectedMessage === "firstLesson"
      ? (form.firstLessonGreetings.find((item) => item.enabled && item.text.trim())?.text ?? "")
      : selectedMessage === "regularLessons"
        ? (form.regularLessonGreetings.find((item) => item.enabled && item.text.trim())?.text ?? "")
        : (form.motivationMessages[selectedMessage][0] ?? "");
  const previewTitle =
    selectedMessage === "firstLesson"
      ? "Первый урок"
      : selectedMessage === "regularLessons"
        ? "Уроки 2–14"
        : ARCHIE_MOTIVATION_MESSAGE_LABELS[selectedMessage];
  const connectionText =
    connectionMessage ||
    (connectionIsStale
      ? "Настройки изменились. Повтори проверку подключения."
      : form.connectionStatus === "connected"
        ? `Последняя проверка успешна · ${form.connectionCheckedAt ? new Date(form.connectionCheckedAt).toLocaleString("ru-RU") : ""}`
        : form.connectionStatus === "error"
          ? `Последняя проверка завершилась ошибкой${form.connectionCheckedAt ? ` · ${new Date(form.connectionCheckedAt).toLocaleString("ru-RU")}` : ""}`
          : form.apiKeyConfigured && form.model
            ? "Ключ настроен · подключение ещё не проверялось"
            : "Ключ или модель ещё не настроены");
  const connectionTone =
    connectionOk === true || (!connectionIsStale && form.connectionStatus === "connected")
      ? "green"
      : connectionOk === false || (!connectionIsStale && form.connectionStatus === "error")
        ? "red"
        : "amber";
  const tabItems = [
    { id: "main" as const, label: "Основные", icon: Settings2 },
    { id: "messages" as const, label: "Сообщения", icon: MessageCircle },
    { id: "provider" as const, label: "ИИ-провайдер", icon: Layers },
    { id: "stats" as const, label: "Статистика", icon: BarChart3 },
    { id: "testing" as const, label: "Тестирование", icon: FlaskConical },
  ];
  const messageGroups: { title: string; items: { id: MessageSelection; label: string }[] }[] = [
    {
      title: "Приветствия",
      items: [
        { id: "firstLesson", label: "Первый урок" },
        { id: "regularLessons", label: "Уроки 2–14" },
      ],
    },
    {
      title: "Домашние задания",
      items: ["homeworkDoing", "homeworkPending", "homeworkApproved", "homeworkReturned"].map(
        (id) => ({
          id: id as MessageSelection,
          label: ARCHIE_MOTIVATION_MESSAGE_LABELS[id as keyof Settings["motivationMessages"]],
        }),
      ),
    },
    {
      title: "Прогресс и достижения",
      items: ["midLesson", "lessonComplete", "halfCourse", "courseComplete"].map((id) => ({
        id: id as MessageSelection,
        label: ARCHIE_MOTIVATION_MESSAGE_LABELS[id as keyof Settings["motivationMessages"]],
      })),
    },
    {
      title: "Упражнения",
      items: ["checkedExercise", "exerciseComplete"].map((id) => ({
        id: id as MessageSelection,
        label: ARCHIE_MOTIVATION_MESSAGE_LABELS[id as keyof Settings["motivationMessages"]],
      })),
    },
    {
      title: "Поддержка",
      items: [{ id: "encouragement", label: "Дополнительная поддержка" }],
    },
  ];
  const selectedIsGreeting =
    selectedMessage === "firstLesson" || selectedMessage === "regularLessons";
  const selectedGreetingOptions =
    selectedMessage === "firstLesson"
      ? form.firstLessonGreetings
      : selectedMessage === "regularLessons"
        ? form.regularLessonGreetings
        : [];

  return (
    <div className="min-w-0 space-y-5 overflow-x-clip">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
            Арчи — ИИ-помощник курса
          </h1>
          <p className="mt-1 text-muted-foreground">
            Управляйте поведением помощника, подключением ИИ и качеством ответов
          </p>
        </div>
        <div className="flex items-center gap-2">
          {mainDirty || providerDirty ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
              Есть несохранённые изменения
            </span>
          ) : null}
          <Button type="button" variant="outline" onClick={onReload}>
            <RefreshCw className="h-4 w-4" /> Обновить
          </Button>
        </div>
      </div>

      {!data.encryptionReady && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <strong>Не настроен ключ шифрования.</strong> Добавь серверный{" "}
          <code>ARCHIE_ENCRYPTION_KEY</code> длиной не менее 32 символов и перезапусти приложение.
          Пока он не задан, API Key нельзя сохранить.
        </div>
      )}

      <div className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric
          icon={form.enabled ? CheckCircle2 : XCircle}
          label="Состояние Арчи"
          value={form.enabled ? "Включён" : "Выключен"}
          tone={form.enabled ? "green" : "amber"}
        />
        <Metric icon={Layers} label="Модель ИИ" value={form.model || "Не выбрана"} />
        <Metric icon={Activity} label="Запросы за 7 дней" value={data.stats.last7Days.requests} />
        <Metric
          icon={XCircle}
          label="Ошибки за 7 дней"
          value={data.stats.last7Days.errors}
          tone={data.stats.last7Days.errors ? "red" : "green"}
        />
      </div>

      <div
        role="tablist"
        aria-label="Разделы настроек Арчи"
        className="flex min-w-0 gap-1 overflow-x-auto rounded-2xl border border-border bg-card p-1 shadow-sm"
      >
        {tabItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => onChangeTab(id)}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors sm:px-5 ${activeTab === id ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted"}`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="min-w-0">
        {activeTab === "main" && (
          <div className="space-y-4">
            <div className="grid min-w-0 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
              <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6">
                <div className="mb-5 flex items-center gap-3">
                  <span className="rounded-xl bg-primary-soft p-2 text-primary">
                    <Settings2 className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-lg font-bold">Общие настройки</h2>
                    <p className="text-sm text-muted-foreground">Базовые параметры помощника.</p>
                  </div>
                </div>
                <label className="flex items-center gap-3 rounded-xl bg-primary-soft/40 p-3 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(event) => onUpdate("enabled", event.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Арчи включён
                </label>
                <div className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
                  <label className="min-w-0 text-sm font-semibold">
                    Имя помощника
                    <Input
                      className={inputClass}
                      value={form.name}
                      onChange={(event) => onUpdate("name", event.target.value)}
                    />
                  </label>
                  <label className="min-w-0 text-sm font-semibold">
                    Подпись
                    <Input
                      className={inputClass}
                      value={form.subtitle}
                      onChange={(event) => onUpdate("subtitle", event.target.value)}
                    />
                  </label>
                </div>
                <label className="mt-4 flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={form.quickActionsEnabled}
                    onChange={(event) => onUpdate("quickActionsEnabled", event.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Показывать быстрые действия
                </label>
              </section>

              <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6">
                <div className="mb-4 flex items-center gap-3">
                  <span className="rounded-xl bg-primary-soft p-2 text-primary">
                    <Bot className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-lg font-bold">Предпросмотр</h2>
                    <p className="text-sm text-muted-foreground">
                      Обновляется вместе с черновиком.
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl bg-muted/50 p-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={archieIdle}
                      alt="Арчи"
                      className="h-12 w-12 rounded-full bg-primary-soft object-cover"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold">{form.name}</p>
                      <p className="text-xs text-muted-foreground">{form.subtitle}</p>
                    </div>
                  </div>
                  <div className="mt-4 rounded-2xl rounded-tl-md bg-primary-soft p-3 text-sm leading-relaxed">
                    {form.firstLessonGreetings.find((item) => item.enabled && item.text.trim())
                      ?.text ||
                      "Привет! Я Арчи, помощник курса. Если что-то будет непонятно, я рядом."}
                  </div>
                  {form.quickActionsEnabled && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {[
                        "Объясни тему урока",
                        "Проверь моё решение",
                        "Подскажи, что делать дальше",
                        "Ответь на вопрос по уроку",
                      ].map((action) => (
                        <span
                          key={action}
                          className="rounded-lg border border-border bg-background px-3 py-2 text-xs"
                        >
                          {action}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>

            <div className="grid min-w-0 gap-4 xl:grid-cols-2">
              <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6">
                <div className="mb-4">
                  <h2 className="text-lg font-bold">Дополнительные инструкции</h2>
                  <p className="text-sm text-muted-foreground">
                    Уточняют стиль и поведение помощника.
                  </p>
                </div>
                <Textarea
                  className="min-h-36 resize-y"
                  rows={5}
                  value={form.systemPrompt}
                  onChange={(event) => onUpdate("systemPrompt", event.target.value)}
                  aria-label="Дополнительные инструкции (system prompt)"
                />
                <p className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Базовые правила безопасности и приватности защищены и не могут быть отменены
                  дополнительными инструкциями.
                </p>
              </section>
              <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6">
                <div className="mb-4">
                  <h2 className="text-lg font-bold">Ограничения</h2>
                  <p className="text-sm text-muted-foreground">
                    Текущие лимиты для ответа и контекста.
                  </p>
                </div>
                <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                  <label className="min-w-0 text-sm font-semibold">
                    Максимум символов
                    <Input
                      className={inputClass}
                      type="number"
                      min={100}
                      max={6000}
                      value={form.maxMessageLength}
                      onChange={(event) => onUpdate("maxMessageLength", Number(event.target.value))}
                    />
                  </label>
                  <label className="min-w-0 text-sm font-semibold">
                    Сообщений истории
                    <Input
                      className={inputClass}
                      type="number"
                      min={0}
                      max={20}
                      value={form.maxHistoryMessages}
                      onChange={(event) =>
                        onUpdate("maxHistoryMessages", Number(event.target.value))
                      }
                    />
                  </label>
                  <label className="min-w-0 text-sm font-semibold">
                    Запросов в минуту
                    <Input
                      className={inputClass}
                      type="number"
                      min={1}
                      max={60}
                      value={form.rateLimitPerMinute}
                      onChange={(event) =>
                        onUpdate("rateLimitPerMinute", Number(event.target.value))
                      }
                    />
                  </label>
                  <label className="min-w-0 text-sm font-semibold">
                    Время ожидания ответа, сек.
                    <Input
                      className={inputClass}
                      type="number"
                      min={5}
                      max={60}
                      step={1}
                      value={Math.round(form.timeoutMs / 1000)}
                      onChange={(event) => onUpdate("timeoutMs", Number(event.target.value) * 1000)}
                    />
                  </label>
                </div>
              </section>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={onSaveMain}
                disabled={!mainDirty || savingMain || savingProvider}
              >
                {savingMain ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Сохранить основные настройки
              </Button>
            </div>
          </div>
        )}

        {activeTab === "messages" && (
          <div className="grid min-w-0 gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
            <aside className="min-w-0 rounded-2xl border border-border bg-card p-3 shadow-sm">
              {messageGroups.map((group) => (
                <div key={group.title} className="border-b border-border py-2 last:border-b-0">
                  <h3 className="px-2 py-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {group.title}
                  </h3>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedMessage(item.id)}
                      className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${selectedMessage === item.id ? "bg-primary-soft font-semibold text-primary" : "text-foreground hover:bg-muted"}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              ))}
            </aside>
            <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
              <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6">
                <div className="mb-5">
                  <h2 className="text-lg font-bold">{previewTitle}</h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedIsGreeting
                      ? "Укажи варианты фразы и отметь те, которые Арчи может отправлять по очереди."
                      : "Сообщение подготовлено заранее, не отправляется в ИИ и не расходует токены. По одному варианту на строку."}
                  </p>
                </div>
                {selectedIsGreeting ? (
                  <GreetingEditor
                    title={previewTitle}
                    description={
                      selectedMessage === "firstLesson"
                        ? "Знакомство и короткое объяснение, чем Арчи поможет."
                        : "Приветствия без повторного представления Арчи."
                    }
                    options={selectedGreetingOptions}
                    onChange={(options) =>
                      onUpdate(
                        selectedMessage === "firstLesson"
                          ? "firstLessonGreetings"
                          : "regularLessonGreetings",
                        options,
                      )
                    }
                  />
                ) : (
                  <label className="block text-sm font-semibold">
                    Варианты сообщений
                    <Textarea
                      className={`${inputClass} min-h-40 resize-y`}
                      rows={5}
                      value={form.motivationMessages[selectedMessage].join("\n")}
                      onChange={(event) =>
                        onUpdate("motivationMessages", {
                          ...form.motivationMessages,
                          [selectedMessage]: event.target.value
                            .split("\n")
                            .slice(0, 8)
                            .map((text) => text.slice(0, 400)),
                        })
                      }
                      aria-label={`Сообщения: ${previewTitle}`}
                      placeholder="По одной фразе на строку"
                    />
                    <span className="mt-2 block text-xs font-normal text-muted-foreground">
                      До 8 вариантов по 400 символов каждый. Строк сейчас:{" "}
                      {form.motivationMessages[selectedMessage].length}.
                    </span>
                  </label>
                )}
                <div className="mt-6 flex justify-end">
                  <Button
                    type="button"
                    onClick={onSaveMain}
                    disabled={!mainDirty || savingMain || savingProvider}
                  >
                    {savingMain ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Сохранить сообщения
                  </Button>
                </div>
              </section>
              <section className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm">
                <h3 className="font-semibold">Предпросмотр сообщения</h3>
                <div className="mt-4 flex items-start gap-2">
                  <img
                    src={archieIdle}
                    alt="Арчи"
                    className="h-9 w-9 shrink-0 rounded-full bg-primary-soft object-cover"
                  />
                  <div className="min-w-0 rounded-2xl rounded-tl-md bg-primary-soft p-3 text-sm leading-relaxed">
                    <span className="mb-1 block text-xs font-semibold text-primary">
                      {form.name} · {previewTitle}
                    </span>
                    {previewMessage || (
                      <span className="text-muted-foreground">
                        Добавь активный текст, чтобы увидеть его здесь.
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-4 rounded-xl border border-primary/15 bg-primary-soft/30 p-3 text-xs text-muted-foreground">
                  Автоматические сообщения показываются напрямую и не отправляются в ИИ.
                </p>
              </section>
            </div>
          </div>
        )}

        {activeTab === "provider" && (
          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)]">
            <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6">
              <div className="mb-5">
                <h2 className="text-lg font-bold">Подключение ИИ-провайдера</h2>
                <p className="text-sm text-muted-foreground">
                  API Key отправляется только серверу, шифруется при хранении и не возвращается в
                  браузер.
                </p>
              </div>
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <label className="min-w-0 text-sm font-semibold">
                  Провайдер
                  <select
                    className={`h-10 w-full rounded-md border border-input bg-background px-3 ${inputClass}`}
                    value={form.provider}
                    onChange={(event) =>
                      props.onUpdate("provider", event.target.value as Settings["provider"])
                    }
                  >
                    <option value="openrouter">OpenRouter</option>
                    <option value="openai">OpenAI</option>
                    <option value="deepseek">DeepSeek</option>
                    <option value="custom">Custom OpenAI-compatible</option>
                  </select>
                </label>
                <label className="min-w-0 text-sm font-semibold">
                  Base URL
                  <Input
                    className={inputClass}
                    value={form.baseUrl}
                    onChange={(event) => onUpdate("baseUrl", event.target.value)}
                    placeholder="https://.../v1"
                  />
                </label>
              </div>
              <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <label className="min-w-0 text-sm font-semibold">
                  API Key
                  <Input
                    className={inputClass}
                    type="password"
                    autoComplete="new-password"
                    value={apiKey}
                    onChange={(event) => {
                      setApiKey(event.target.value);
                      setRemoveApiKey(false);
                    }}
                    placeholder={
                      form.apiKeyConfigured
                        ? `Сохранён ${form.apiKeyMask} · пустое поле оставит ключ`
                        : "Введите API Key"
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onFetchModels}
                  disabled={
                    loadingModels ||
                    (form.provider !== "openrouter" && !apiKey && !form.apiKeyConfigured)
                  }
                >
                  {loadingModels ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Загрузить модели
                </Button>
              </div>
              {form.apiKeyConfigured && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/60 p-3 text-sm">
                  <span>
                    Ключ настроен: <strong>{form.apiKeyMask}</strong>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Удалить сохранённый ключ провайдера? Арчи не сможет обращаться к модели после удаления.",
                        )
                      ) {
                        setRemoveApiKey(true);
                        setApiKey("");
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                    Удалить ключ
                  </Button>
                </div>
              )}
              {removeApiKey && (
                <p className="mt-2 text-sm text-destructive">
                  Ключ будет удалён при сохранении настроек.
                </p>
              )}
              <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <label className="min-w-0 text-sm font-semibold">
                  Модель
                  {models.length ? (
                    <select
                      className={`h-10 w-full rounded-md border border-input bg-background px-3 ${inputClass}`}
                      value={form.model}
                      onChange={(event) => onUpdate("model", event.target.value)}
                    >
                      <option value="">Выбери модель</option>
                      {models.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.name} · {model.id}
                          {model.free ? " · Бесплатно" : ""}
                          {model.pricing ? ` · ${model.pricing}` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      className={inputClass}
                      value={form.model}
                      onChange={(event) => onUpdate("model", event.target.value)}
                      placeholder="ID модели, например provider/model"
                    />
                  )}
                </label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onCheckConnection}
                  disabled={checking || !form.model}
                >
                  {checking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wifi className="h-4 w-4" />
                  )}
                  Проверить подключение
                </Button>
              </div>
              <div
                className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-sm ${connectionTone === "green" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : connectionTone === "red" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{checking ? "Проверяем подключение…" : connectionText}</span>
              </div>
              <div className="mt-5 flex justify-end">
                <Button
                  type="button"
                  onClick={onSaveProvider}
                  disabled={
                    !providerDirty ||
                    savingMain ||
                    savingProvider ||
                    (!data.encryptionReady && !!apiKey)
                  }
                >
                  {savingProvider ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Сохранить настройки провайдера
                </Button>
              </div>
            </section>
            <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-bold">Состояние подключения</h2>
              <div className="mt-4 space-y-3 text-sm">
                <p className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${form.apiKeyConfigured && !removeApiKey ? "bg-emerald-500" : "bg-amber-500"}`}
                  />
                  {form.apiKeyConfigured && !removeApiKey ? "Ключ настроен" : "Ключ не настроен"}
                </p>
                <p>
                  Провайдер: <strong>{form.provider}</strong>
                </p>
                <p>
                  Модель: <strong className="break-all">{form.model || "не выбрана"}</strong>
                </p>
                {form.connectionCheckedAt && (
                  <p>
                    Последняя проверка:{" "}
                    <strong>{new Date(form.connectionCheckedAt).toLocaleString("ru-RU")}</strong>
                  </p>
                )}
              </div>
              <p className="mt-5 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                При изменении провайдера, Base URL, модели или ключа предыдущая проверка становится
                неактуальной. Сначала сохрани настройки, затем повтори проверку.
              </p>
            </section>
          </div>
        )}

        {activeTab === "stats" && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-primary/15 bg-card p-4">
              <span className="rounded-xl bg-primary-soft p-2 text-primary">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-bold">Статистика Арчи</h2>
                <p className="text-sm text-muted-foreground">
                  Сохраняются только агрегаты запросов и токенов. Содержание диалогов студентов не
                  сохраняется.
                </p>
              </div>
            </div>
            <div className="grid min-w-0 gap-4 xl:grid-cols-2">
              {[
                { label: "Сегодня · московское время", value: data.stats.today },
                { label: "Последние 7 дней", value: data.stats.last7Days },
              ].map(({ label, value }) => (
                <section
                  key={label}
                  className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-sm"
                >
                  <h3 className="font-semibold">{label}</h3>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Metric icon={Activity} label="Запросы" value={value.requests} />
                    <Metric
                      icon={XCircle}
                      label="Ошибки"
                      value={value.errors}
                      tone={value.errors ? "red" : "green"}
                    />
                    <Metric
                      icon={Sparkles}
                      label="Входные токены"
                      value={value.inputTokens.toLocaleString("ru-RU")}
                    />
                    <Metric
                      icon={Sparkles}
                      label="Выходные токены"
                      value={value.outputTokens.toLocaleString("ru-RU")}
                    />
                    <Metric
                      icon={Layers}
                      label="Всего токенов"
                      value={value.totalTokens.toLocaleString("ru-RU")}
                    />
                  </div>
                </section>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              API предоставляет агрегаты за сегодня и за 7 дней. Подневная детализация не
              предоставляется, поэтому график не строится.
            </p>
          </div>
        )}

        {activeTab === "testing" && (
          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.15fr)]">
            <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <span className="rounded-xl bg-primary-soft p-2 text-primary">
                  <FlaskConical className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-bold">Настройки теста</h2>
                  <p className="text-sm text-muted-foreground">
                    Проверь ответы по выбранному уроку.
                  </p>
                </div>
              </div>
              <label className="block text-sm font-semibold">
                Урок
                <select
                  className={`h-10 w-full rounded-md border border-input bg-background px-3 ${inputClass}`}
                  value={testLessonId}
                  onChange={(event) => setTestLessonId(event.target.value)}
                >
                  {data.lessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      Урок {lesson.day_number} · {lesson.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mt-4 block text-sm font-semibold">
                Вопрос для теста
                <Textarea
                  className={`${inputClass} min-h-28 resize-y`}
                  rows={4}
                  value={testQuestion}
                  onChange={(event) => setTestQuestion(event.target.value)}
                  placeholder="Напиши вопрос по материалу выбранного урока"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      onTestArchie();
                    }
                  }}
                />
              </label>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={onTestArchie}
                  disabled={testing || !testQuestion.trim() || !testLessonId || !form.model}
                >
                  {testing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Отправить
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setTestQuestion("");
                    onClearTests();
                  }}
                  disabled={!testQuestion && testTurns.length === 0}
                >
                  <Trash2 className="h-4 w-4" />
                  Очистить
                </Button>
              </div>
              <div className="mt-5 rounded-xl border border-primary/15 bg-primary-soft/30 p-3 text-xs text-muted-foreground">
                <strong className="text-foreground">Источник настроек:</strong> текущие значения
                формы, включая несохранённый черновик. Используется защищённый контекст урока.
                Тестовые сообщения не добавляются в историю студентов.
              </div>
            </section>
            <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <span className="rounded-xl bg-primary-soft p-2 text-primary">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-bold">Ответ Арчи</h2>
                  <p className="text-sm text-muted-foreground">
                    {form.name} · тестовая переписка видна только администратору
                  </p>
                </div>
              </div>
              {testTurns.length === 0 ? (
                <div className="grid min-h-64 place-items-center rounded-2xl bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                  <div>
                    <img
                      src={archieIdle}
                      alt="Арчи"
                      className="mx-auto mb-3 h-16 w-16 rounded-full bg-primary-soft object-cover"
                    />
                    Отправь вопрос, чтобы проверить ответ помощника.
                  </div>
                </div>
              ) : (
                <div className="max-h-[560px] min-h-64 space-y-4 overflow-y-auto rounded-2xl bg-muted/30 p-3 sm:p-4">
                  {testTurns.map((turn, index) => (
                    <div key={`${index}-${turn.question}`} className="space-y-3">
                      <div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-md bg-primary p-3 text-sm text-primary-foreground">
                        <span className="mb-1 block text-xs opacity-75">Вы</span>
                        {turn.question}
                      </div>
                      <div className="flex max-w-[94%] items-start gap-2">
                        <img
                          src={archieIdle}
                          alt="Арчи"
                          className="h-8 w-8 shrink-0 rounded-full bg-primary-soft object-cover"
                        />
                        <div
                          className={`min-w-0 rounded-2xl rounded-tl-md p-3 text-sm ${turn.type === "Ошибка" ? "bg-rose-50 text-rose-900" : "bg-card"}`}
                        >
                          <span className="mb-1 block text-xs font-semibold text-muted-foreground">
                            {form.name} · {turn.type}
                          </span>
                          {turn.answer || (
                            <span className="inline-flex items-center gap-2 text-muted-foreground">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Думает…
                            </span>
                          )}
                          {turn.answer && (
                            <p className="mt-2 text-xs text-muted-foreground">
                              Время ответа: {(turn.durationMs / 1000).toFixed(1)} сек.
                              {turn.totalTokens !== undefined
                                ? ` · ${turn.totalTokens.toLocaleString("ru-RU")} токенов`
                                : ""}
                            </p>
                          )}
                          {turn.answer &&
                            turn.inputTokens !== undefined &&
                            turn.outputTokens !== undefined && (
                              <p className="text-xs text-muted-foreground">
                                Вход: {turn.inputTokens.toLocaleString("ru-RU")} · Выход:{" "}
                                {turn.outputTokens.toLocaleString("ru-RU")}
                              </p>
                            )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-primary/15 bg-primary-soft/20 p-3 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                Тест не сохраняет диалоги студентов и не меняет статистику их уроков. В
                агрегированной статистике учитываются только технические показатели тестового
                запроса.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
