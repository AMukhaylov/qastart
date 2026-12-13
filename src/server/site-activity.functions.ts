import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { isIP } from "node:net";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  normalizeActivityLabel,
  normalizeActivityPath,
  normalizeActivityTarget,
} from "@/lib/site-activity";
import { getUserIdForAccessToken } from "./admin-auth.server";

const eventSchema = z.object({
  visitorId: z.string().uuid(),
  eventType: z.enum(["page_view", "click"]),
  pagePath: z.string().min(1).max(200).startsWith("/"),
  actionLabel: z.string().max(120).nullable().optional(),
  targetPath: z.string().max(300).nullable().optional(),
  accessToken: z.string().min(20).nullable().optional(),
});

const reportSchema = z.object({
  accessToken: z.string().min(20),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
});
let lastRetentionCleanupAt = 0;

function scheduleRetentionCleanup() {
  if (Date.now() - lastRetentionCleanupAt < 24 * 60 * 60 * 1000) return;
  lastRetentionCleanupAt = Date.now();
  void (async () => {
    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { error } = await supabaseAdmin
      .from("site_activity_events")
      .delete()
      .lt("occurred_at", cutoff);
    if (error) lastRetentionCleanupAt = 0;
  })().catch(() => {
    lastRetentionCleanupAt = 0;
  });
}

export const recordSiteActivity = createServerFn({ method: "POST" })
  .inputValidator((data) => eventSchema.parse(data))
  .handler(async ({ data }) => {
    const origin = getRequestHeader("origin");
    if (
      origin &&
      !["https://startqa.ru", "https://www.startqa.ru"].includes(origin) &&
      !(process.env.NODE_ENV !== "production" && /^https?:\/\/localhost(:\d+)?$/.test(origin))
    )
      return { recorded: false };

    let userId: string | null = null;
    if (data.accessToken) {
      try {
        userId = await getUserIdForAccessToken(data.accessToken, 1);
      } catch {
        // Expired or invalid sessions are treated as anonymous visits.
        userId = null;
      }
    }
    if (userId) {
      const { data: roles, error: roleError } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      if (roleError) return { recorded: false };
      if (roles?.some((role) => role.role === "admin")) return { recorded: false };
    }

    scheduleRetentionCleanup();
    const pagePath = normalizeActivityPath(data.pagePath);
    if (!pagePath) return { recorded: false };
    const ipHeader =
      getRequestHeader("cf-connecting-ip")?.trim() || getRequestHeader("x-real-ip")?.trim();
    const ipAddress = ipHeader && isIP(ipHeader) ? ipHeader : null;
    const { error } = await supabaseAdmin.from("site_activity_events").insert({
      visitor_id: data.visitorId,
      user_id: userId,
      ip_address: ipAddress,
      event_type: data.eventType,
      page_path: pagePath,
      action_label: normalizeActivityLabel(data.actionLabel),
      target_path: data.targetPath ? normalizeActivityTarget(data.targetPath) : null,
    });
    if (error) throw new Error("Не удалось записать событие посещения");
    return { recorded: true };
  });

export const getAdminSiteActivity = createServerFn({ method: "POST" })
  .inputValidator((data) => reportSchema.parse(data))
  .handler(async ({ data }) => {
    const adminId = await getUserIdForAccessToken(data.accessToken);
    const { data: role, error: roleError } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("user_id", adminId)
      .eq("role", "admin")
      .maybeSingle();
    if (roleError) throw roleError;
    if (!role) throw new Error("Недостаточно прав");

    const since = new Date(Date.now() - data.days * 24 * 60 * 60 * 1000).toISOString();
    const events = [];
    for (let offset = 0; offset < 5000; offset += 1000) {
      const { data: page, error } = await supabaseAdmin
        .from("site_activity_events")
        .select(
          "id,visitor_id,user_id,ip_address,event_type,page_path,action_label,target_path,occurred_at",
        )
        .gte("occurred_at", since)
        .order("occurred_at", { ascending: false })
        .range(offset, offset + 999);
      if (error) throw error;
      events.push(...(page ?? []));
      if ((page?.length ?? 0) < 1000) break;
    }

    const userIds = [
      ...new Set((events ?? []).flatMap((event) => (event.user_id ? [event.user_id] : []))),
    ];
    const profilesResult = userIds.length
      ? await supabaseAdmin.from("profiles").select("id,full_name,login").in("id", userIds)
      : { data: [], error: null };
    if (profilesResult.error) throw profilesResult.error;
    const profiles = Object.fromEntries(
      (profilesResult.data ?? []).map((profile) => [
        profile.id,
        { fullName: profile.full_name, login: profile.login },
      ]),
    );

    return {
      generatedAt: new Date().toISOString(),
      events: (events ?? []).map((event) => ({
        id: event.id,
        visitorId: event.visitor_id,
        userId: event.user_id,
        user: event.user_id ? (profiles[event.user_id] ?? null) : null,
        ipAddress: event.ip_address,
        eventType: event.event_type as "page_view" | "click",
        pagePath: event.page_path,
        actionLabel: event.action_label,
        targetPath: event.target_path,
        occurredAt: event.occurred_at,
      })),
    };
  });
