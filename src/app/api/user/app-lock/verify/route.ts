import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { validateCSRFRequest } from "@/lib/csrf";
import { readJsonRecord } from "@/lib/api-validation";
import { sha256Hex } from "@/lib/server-crypto";
import { userRateLimitResponse } from "@/lib/security-rate-limit";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { FAILED_VERIFY_MIN_DURATION_MS } from "@/lib/constants";

const VerifyPinSchema = z
  .object({
    pinHash: z.string().trim().min(8).max(128),
  })
  .strict();

function timingSafeMatchHex(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, "utf8");
  const rightBuf = Buffer.from(right, "utf8");
  if (leftBuf.length !== rightBuf.length) return false;
  return timingSafeEqual(leftBuf, rightBuf);
}

async function padFailure(startedAt: number): Promise<void> {
  const remaining = FAILED_VERIFY_MIN_DURATION_MS - (Date.now() - startedAt);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  if (!validateCSRFRequest(req)) {
    return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rateLimited = await userRateLimitResponse({
    userId: session.user.id,
    ...RATE_LIMITS.appLockVerify,
  });
  if (rateLimited) return rateLimited;

  const rawBody = await readJsonRecord(req);
  const parsed = VerifyPinSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid PIN payload." }, { status: 400 });
  }

  const vault = await prisma.passwordVault.findUnique({
    where: { userId: session.user.id },
    select: {
      appLockPinHash: true,
      appLockWrappedKey: true,
    },
  });

  if (!vault?.appLockPinHash) {
    return NextResponse.json(
      { valid: false, error: "App Lock PIN is not configured." },
      { status: 404 },
    );
  }

  const expectedVerifier = sha256Hex(`app-lock-verifier:${parsed.data.pinHash}`);
  const isValid = timingSafeMatchHex(expectedVerifier, vault.appLockPinHash);

  if (!isValid) {
    await padFailure(startedAt);
    return NextResponse.json({ valid: false, error: "Incorrect PIN." }, { status: 401 });
  }

  return NextResponse.json(
    {
      valid: true,
      wrappedKey: vault.appLockWrappedKey ?? null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
