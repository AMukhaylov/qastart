import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRolesForAccessToken, getUserIdForAccessToken } from "./admin-auth.server";
import { notifyAdminsStudentPasswordRecovered } from "./notifications.server";

const input = z.object({ accessToken: z.string().min(20).max(4096) });

export const notifyAdminsStudentRecoveryCompleted = createServerFn({ method: "POST" })
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }) => {
    const [userId, roles] = await Promise.all([
      getUserIdForAccessToken(data.accessToken),
      getRolesForAccessToken(data.accessToken),
    ]);
    if (!roles.includes("student") || roles.includes("admin")) return { notified: false };

    await notifyAdminsStudentPasswordRecovered({ userId });
    return { notified: true };
  });
