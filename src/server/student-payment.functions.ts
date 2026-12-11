import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getUserIdForAccessToken } from "./admin-auth.server";
import { notifyAdminsStudentPaymentReported } from "./notifications.server";

const tokenSchema = z.object({ accessToken: z.string().min(20).max(4096) });

async function notifyRequest(input: { id: string; userId: string; priceKopecks: number }) {
  const [{ data: profile, error: profileError }, { data: settings, error: settingsError }] =
    await Promise.all([
      supabaseAdmin.from("profiles").select("full_name").eq("id", input.userId).maybeSingle(),
      // The generated Supabase client types predate the additive commerce tables.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabaseAdmin as never as { from: (name: string) => any })
        .from("commerce_settings")
        .select("price_kopecks")
        .eq("id", true)
        .maybeSingle(),
    ]);
  if (profileError) throw profileError;
  if (settingsError) throw settingsError;
  await notifyAdminsStudentPaymentReported({
    requestId: input.id,
    userId: input.userId,
    studentName: profile?.full_name?.trim() || "Студент",
    priceKopecks: Number(settings?.price_kopecks ?? input.priceKopecks),
  });
}

export const submitStudentPaymentRequest = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    // The generated Supabase client types predate the additive commerce tables.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = supabaseAdmin as never as { from: (name: string) => any };

    const [
      { data: enrollment, error: enrollmentError },
      { data: firstLesson, error: lessonError },
      { data: settings, error: settingsError },
    ] = await Promise.all([
      db.from("course_enrollments").select("kind,status").eq("user_id", userId).maybeSingle(),
      supabaseAdmin.from("lessons").select("id").eq("day_number", 1).maybeSingle(),
      db.from("commerce_settings").select("price_kopecks").eq("id", true).maybeSingle(),
    ]);
    if (enrollmentError) throw enrollmentError;
    if (lessonError) throw lessonError;
    if (settingsError) throw settingsError;
    if (enrollment?.kind !== "trial" || enrollment.status !== "trial") {
      throw new Error("Запрос доступен только для бесплатного доступа к первому уроку");
    }
    if (!firstLesson) throw new Error("Первый урок не найден");

    const { data: progress, error: progressError } = await supabaseAdmin
      .from("lesson_progress")
      .select("id")
      .eq("user_id", userId)
      .eq("lesson_id", firstLesson.id)
      .eq("completed", true)
      .maybeSingle();
    if (progressError) throw progressError;
    if (!progress) throw new Error("Сначала заверши первый урок");

    const { data: existing, error: existingError } = await db
      .from("course_payment_requests")
      .select("id,price_kopecks")
      .eq("user_id", userId)
      .eq("status", "awaiting_confirmation")
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      await notifyRequest({
        id: existing.id,
        userId,
        priceKopecks: Number(existing.price_kopecks),
      });
      return { submitted: true, alreadySubmitted: true };
    }

    const priceKopecks = Number(settings?.price_kopecks ?? 500000);
    const { data: request, error: insertError } = await db
      .from("course_payment_requests")
      .insert({ user_id: userId, price_kopecks: priceKopecks })
      .select("id,price_kopecks")
      .single();
    if (insertError?.code === "23505") {
      const { data: racedRequest, error: raceError } = await db
        .from("course_payment_requests")
        .select("id,price_kopecks")
        .eq("user_id", userId)
        .eq("status", "awaiting_confirmation")
        .single();
      if (raceError) throw raceError;
      await notifyRequest({
        id: racedRequest.id,
        userId,
        priceKopecks: Number(racedRequest.price_kopecks),
      });
      return { submitted: true, alreadySubmitted: true };
    }
    if (insertError) throw insertError;

    await notifyRequest({
      id: request.id,
      userId,
      priceKopecks: Number(request.price_kopecks),
    });
    return { submitted: true, alreadySubmitted: false };
  });
