import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import {
  exchangeCodeForTokens,
  setupGoogleDriveConnection,
  verifyGoogleDriveOAuthState,
} from "@/lib/google-drive/oauth";
import { prisma } from "@/lib/prisma";

async function redirectTarget(origin: string, userId: string, params: Record<string, string>) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { onboardingCompletedAt: true },
  });
  const base = user?.onboardingCompletedAt ? "/settings" : "/onboarding";
  const query = new URLSearchParams(params).toString();
  return new URL(`${base}?${query}`, origin);
}

export async function GET(req: NextRequest) {
  try {
    const origin = req.nextUrl.origin;
    const searchParams = req.nextUrl.searchParams;
    const userId = verifyGoogleDriveOAuthState(searchParams.get("state"));
    const currentUser = await getCurrentUser();
    if (!userId || !currentUser || currentUser.id !== userId) {
      return NextResponse.redirect(new URL("/settings?drive_error=invalid_state", origin));
    }

    const error = searchParams.get("error");
    if (error) {
      return NextResponse.redirect(
        await redirectTarget(origin, userId, { drive_error: "access_denied" }),
      );
    }

    const code = searchParams.get("code");
    if (!code) {
      return NextResponse.redirect(
        await redirectTarget(origin, userId, { drive_error: "no_code" }),
      );
    }

    const tokens = await exchangeCodeForTokens(code);
    await setupGoogleDriveConnection(userId, tokens);

    return NextResponse.redirect(await redirectTarget(origin, userId, { drive_connected: "true" }));
  } catch (error) {
    console.error("Google Drive callback error:", error);
    return NextResponse.redirect(new URL("/settings?drive_error=callback_failed", req.url));
  }
}
