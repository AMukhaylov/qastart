import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getAvatarPresetById } from "@/lib/avatar-presets";
import { getUserIdForAccessToken } from "./admin-auth.server";
import { getCourseScheduleForUser } from "./course-schedule.server";

const updatePresetAvatarInput = z.object({
  accessToken: z.string().min(20),
  presetId: z.string().min(1),
});

const profileAccessInput = z.object({ accessToken: z.string().min(20) });

export const getProfileCourseAccess = createServerFn({ method: "POST" })
  .inputValidator((data) => profileAccessInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const [schedule, { data: paymentRequests, error: paymentRequestError }] = await Promise.all([
      getCourseScheduleForUser(userId),
      // The generated Supabase client types predate the additive commerce tables.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabaseAdmin as never as { from: (name: string) => any })
        .from("course_payment_requests")
        .select("status,created_at")
        .eq("user_id", userId)
        .in("status", ["awaiting_confirmation", "confirmed", "rejected"])
        .order("created_at", { ascending: false })
        .limit(1),
    ]);
    if (paymentRequestError) throw paymentRequestError;
    const courseEnrollment = ["individual", "group"].includes(schedule.enrollmentKind ?? "");
    const enrollmentStatus = schedule.enrollmentStatus;
    const fullCourseAccess =
      schedule.hasFullAccess ||
      (courseEnrollment && enrollmentStatus === "pending_start") ||
      (courseEnrollment &&
        ["active", "completed"].includes(enrollmentStatus ?? "") &&
        Boolean(schedule.accessUntil && Date.parse(schedule.accessUntil) > Date.now())) ||
      (schedule.enrollmentKind === "legacy" &&
        ["active", "completed"].includes(enrollmentStatus ?? ""));

    return {
      fullCourseAccess,
      coursePriceKopecks: schedule.coursePriceKopecks,
      paymentRequestStatus: paymentRequests?.[0]?.status ?? null,
    };
  });

export const updatePresetAvatarForCurrentUser = createServerFn({ method: "POST" })
  .inputValidator((data) => updatePresetAvatarInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const preset = getAvatarPresetById(data.presetId);

    if (!preset) {
      throw new Error("Аватар не найден");
    }

    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ avatar_url: preset.imageUrl })
      .eq("id", userId);

    if (error) throw error;

    return { avatar_url: preset.imageUrl };
  });
