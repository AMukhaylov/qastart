/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getUserIdForAccessToken } from "./admin-auth.server";
import { notifyAdminsStudentPaymentReported } from "./notifications.server";

const tokenSchema = z.object({ accessToken: z.string().min(20).max(4096) });

async function notifyRequest(input: { id: string; userId: string; totalKopecks: number }) {
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", input.userId)
    .maybeSingle();
  if (profileError) throw profileError;
  await notifyAdminsStudentPaymentReported({
    requestId: input.id,
    userId: input.userId,
    studentName: profile?.full_name?.trim() || "Студент",
    priceKopecks: input.totalKopecks,
  });
}

export const submitStudentPaymentRequest = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const userId = await getUserIdForAccessToken(data.accessToken);
    // The generated Supabase client types predate the additive commerce tables.
    const db = supabaseAdmin as never as { from: (name: string) => any };

    const [
      { data: enrollment, error: enrollmentError },
      { data: firstLesson, error: lessonError },
    ] = await Promise.all([
      db.from("course_enrollments").select("kind,status").eq("user_id", userId).maybeSingle(),
      supabaseAdmin.from("lessons").select("id").eq("day_number", 1).maybeSingle(),
    ]);
    if (enrollmentError) throw enrollmentError;
    if (lessonError) throw lessonError;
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
      .select("id,price_kopecks,discount_kopecks,total_kopecks")
      .eq("user_id", userId)
      .eq("status", "awaiting_confirmation")
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      await notifyRequest({
        id: existing.id,
        userId,
        totalKopecks: Number(existing.total_kopecks),
      });
      return { submitted: true, alreadySubmitted: true };
    }

    const { data: rpcResult, error: insertError } = await (
      supabaseAdmin as never as {
        rpc: (name: string, args: Record<string, unknown>) => any;
      }
    ).rpc("create_student_course_payment_request", { p_user_id: userId });
    if (insertError) throw insertError;
    const request = Array.isArray(rpcResult) ? rpcResult[0] : rpcResult;
    if (!request) throw new Error("Не удалось создать запрос на оплату");

    await notifyRequest({
      id: request.id,
      userId,
      totalKopecks: Number(request.total_kopecks),
    });
    return { submitted: true, alreadySubmitted: request.already_submitted === true };
  });
