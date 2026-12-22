import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { getRolesForAccessToken } from "./admin-auth.server";
import { hideSqlAnswerKeyFromStudent } from "./sql-sandbox-assessment.server";

const eventInput = z.object({
  visitorId: z.string().uuid(),
  eventType: z.enum([
    "page_view",
    "lesson_started",
    "answer",
    "lesson_completed",
    "registration_click",
  ]),
  eventKey: z.string().uuid().optional(),
  detail: z
    .string()
    .regex(/^\d+(,\d+)*$/)
    .max(100)
    .optional(),
  utmSource: z
    .string()
    .regex(/^[\p{L}\p{N}_. {}+-]*$/u)
    .max(100)
    .optional(),
  utmMedium: z
    .string()
    .regex(/^[\p{L}\p{N}_. {}+-]*$/u)
    .max(100)
    .optional(),
  utmCampaign: z
    .string()
    .regex(/^[\p{L}\p{N}_. {}+-]*$/u)
    .max(150)
    .optional(),
});

export const getPublicFreeLesson = createServerFn({ method: "GET" }).handler(async () => {
  const { data: lesson, error: lessonError } = await supabaseAdmin
    .from("lessons")
    .select("id,day_number,title,description,content_md")
    .eq("day_number", 1)
    .maybeSingle();
  if (lessonError) throw lessonError;
  if (!lesson) throw new Error("Первый урок пока недоступен");

  const { data: blocks, error: blocksError } = await supabaseAdmin
    .from("lesson_blocks")
    .select("id,lesson_id,block_type,position,content")
    .eq("lesson_id", lesson.id)
    .order("position");
  if (blocksError) throw blocksError;

  return {
    lesson: {
      title: lesson.title,
      description: lesson.description,
      content: lesson.content_md,
    },
    blocks: (blocks ?? [])
      .filter((block) => (block.content as Record<string, unknown>).visible !== false)
      .map((block) =>
        hideSqlAnswerKeyFromStudent({
          ...block,
          content: block.content as Json,
        } as { block_type: string; content: Json } & Omit<typeof block, "content">),
      ),
  };
});

export const recordFreeLessonEvent = createServerFn({ method: "POST" })
  .validator((data) => eventInput.parse(data))
  .handler(async ({ data }) => {
    const origin = getRequestHeader("origin");
    if (
      origin &&
      !["https://startqa.ru", "https://www.startqa.ru"].includes(origin) &&
      !(process.env.NODE_ENV !== "production" && /^https?:\/\/localhost(:\d+)?$/.test(origin))
    )
      return { saved: false };
    const { error } = await supabaseAdmin.from("free_lesson_events").insert({
      visitor_id: data.visitorId,
      event_type: data.eventType,
      event_key: data.eventKey || null,
      detail: data.detail || null,
      utm_source: data.utmSource || null,
      utm_medium: data.utmMedium || null,
      utm_campaign: data.utmCampaign || null,
    });
    if (error) throw error;
    return { saved: true };
  });

const reportInput = z.object({
  accessToken: z.string().min(20),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
});

const eventLabels: Record<string, string> = {
  page_view: "Открыл страницу",
  lesson_started: "Начал урок",
  answer: "Ответил на вопрос",
  lesson_completed: "Завершил урок",
  registration_click: "Перешёл к регистрации",
};

export const getAdminFreeLessonAnalytics = createServerFn({ method: "POST" })
  .validator((data) => reportInput.parse(data))
  .handler(async ({ data }) => {
    const roles = await getRolesForAccessToken(data.accessToken);
    if (!roles.includes("admin")) throw new Error("Недостаточно прав");

    const since = new Date(Date.now() - data.days * 24 * 60 * 60 * 1000).toISOString();
    const { data: events, error } = await supabaseAdmin
      .from("free_lesson_events")
      .select(
        "visitor_id,event_type,event_key,detail,created_at,utm_source,utm_medium,utm_campaign",
      )
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(20000);
    if (error) throw error;

    const { data: firstLesson } = await supabaseAdmin
      .from("lessons")
      .select("id")
      .eq("day_number", 1)
      .maybeSingle();
    const { data: questionBlocks, error: questionError } = firstLesson
      ? await supabaseAdmin
          .from("lesson_blocks")
          .select("id,block_type,content")
          .eq("lesson_id", firstLesson.id)
          .in("block_type", ["question", "visual_choice"])
      : { data: [] };
    if (questionError) throw questionError;
    const questionById = new Map(
      (questionBlocks ?? []).map((block) => {
        const content = block.content as Record<string, unknown>;
        const options = Array.isArray(content.options)
          ? content.options.filter((value): value is string => typeof value === "string")
          : [];
        return [
          block.id,
          {
            question:
              (typeof content.question === "string" && content.question) ||
              (typeof content.title === "string" && content.title) ||
              (typeof content.prompt === "string" && content.prompt) ||
              "Вопрос урока",
            options,
          },
        ] as const;
      }),
    );

    const rows = events ?? [];
    const campaignCounts = new Map<
      string,
      { source: string; medium: string; campaign: string; views: number; visitors: Set<string> }
    >();
    for (const row of rows) {
      if (row.event_type !== "page_view") continue;
      const source = row.utm_source ?? "(без utm_source)";
      const medium = row.utm_medium ?? "—";
      const campaign = row.utm_campaign ?? "—";
      const key = `${source}\u0000${medium}\u0000${campaign}`;
      const item = campaignCounts.get(key) ?? {
        source,
        medium,
        campaign,
        views: 0,
        visitors: new Set<string>(),
      };
      item.views += 1;
      item.visitors.add(row.visitor_id);
      campaignCounts.set(key, item);
    }
    const uniqueVisitors = new Map<string, Set<string>>();
    for (const type of [
      "page_view",
      "lesson_started",
      "answer",
      "lesson_completed",
      "registration_click",
    ]) {
      uniqueVisitors.set(
        type,
        new Set(rows.filter((row) => row.event_type === type).map((row) => row.visitor_id)),
      );
    }
    const answerCounts = new Map<string, Map<string, number>>();
    for (const row of rows) {
      if (row.event_type !== "answer" || !row.event_key || !row.detail) continue;
      const byChoice = answerCounts.get(row.event_key) ?? new Map<string, number>();
      for (const choice of row.detail.split(",").filter(Boolean)) {
        byChoice.set(choice, (byChoice.get(choice) ?? 0) + 1);
      }
      answerCounts.set(row.event_key, byChoice);
    }

    return {
      days: data.days,
      totalEvents: rows.length,
      pageViews: rows.filter((row) => row.event_type === "page_view").length,
      visits: uniqueVisitors.get("page_view")?.size ?? 0,
      starts: uniqueVisitors.get("lesson_started")?.size ?? 0,
      answerVisitors: uniqueVisitors.get("answer")?.size ?? 0,
      answers: rows.filter((row) => row.event_type === "answer").length,
      completions: uniqueVisitors.get("lesson_completed")?.size ?? 0,
      registrationClicks: uniqueVisitors.get("registration_click")?.size ?? 0,
      campaigns: [...campaignCounts.values()]
        .map(({ visitors, ...item }) => ({ ...item, visitors: visitors.size }))
        .sort((a, b) => b.views - a.views),
      answerChoices: [...answerCounts.entries()].map(([eventKey, choices]) => ({
        eventKey,
        question: questionById.get(eventKey)?.question ?? "Вопрос урока",
        choices: [...choices.entries()]
          .map(([choice, count]) => ({
            choice,
            label:
              questionById.get(eventKey)?.options[Number(choice)] ??
              `Вариант ${Number(choice) + 1}`,
            count,
          }))
          .sort((a, b) => Number(a.choice) - Number(b.choice)),
      })),
      recentEvents: rows.slice(0, 100).map((row) => ({
        visitor: row.visitor_id.slice(0, 8),
        event: eventLabels[row.event_type] ?? row.event_type,
        eventKey: row.event_key,
        detail: row.detail,
        question: row.event_key ? (questionById.get(row.event_key)?.question ?? null) : null,
        choiceLabels:
          row.event_type === "answer" && row.event_key && row.detail
            ? row.detail
                .split(",")
                .filter(Boolean)
                .map(
                  (choice) =>
                    questionById.get(row.event_key!)?.options[Number(choice)] ??
                    `Вариант ${Number(choice) + 1}`,
                )
            : [],
        createdAt: row.created_at,
      })),
    };
  });
