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
const updateProfileNameInput = z.object({
  accessToken: z.string().min(20),
  firstName: z.string().trim().min(1, "Укажи имя").max(80),
  lastName: z.string().trim().max(80).optional().default(""),
});

export const updateProfileNameForCurrentUser = createServerFn({ method: "POST" })
  .inputValidator((data) => updateProfileNameInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const fullName = [data.firstName, data.lastName].filter(Boolean).join(" ");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ full_name: fullName })
      .eq("id", userId);

    if (error) throw error;
    return { full_name: fullName };
  });

export const getProfileCourseAccess = createServerFn({ method: "POST" })
  .inputValidator((data) => profileAccessInput.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    const schedule = await getCourseScheduleForUser(userId);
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

    return { fullCourseAccess };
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
