import { NextRequest } from "next/server";

import { getCurrentUser } from "@/auth";
import { apiError, apiSuccess } from "@/lib/api-response";
import { validateCSRFRequest } from "@/lib/csrf";
import { invalidateUserSessions } from "@/lib/session-validation";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError("Unauthorized", 401);
  if (!validateCSRFRequest(req)) return apiError("Invalid CSRF token", 403);
  await invalidateUserSessions(user.id);
  return apiSuccess({
    success: true,
    message: "All active sessions have been invalidated. Sign in again to continue.",
  });
}
