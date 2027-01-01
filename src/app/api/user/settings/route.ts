import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { isValidTimezone } from "@/lib/timezone";

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!validateCSRFRequest(req))
      return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
    const parsed = z
      .object({
        defaultStorageProvider: z.literal("GOOGLE_DRIVE").optional(),
        timezone: z.string().trim().max(64).optional().nullable(),
      })
      .strict()
      .refine((v) => v.defaultStorageProvider !== undefined || v.timezone !== undefined, {
        message: "Nothing to update.",
      })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
    }

    if (parsed.data.timezone && !isValidTimezone(parsed.data.timezone)) {
      return NextResponse.json({ error: "Invalid timezone." }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(parsed.data.defaultStorageProvider !== undefined
          ? { defaultStorageProvider: parsed.data.defaultStorageProvider }
          : {}),
        ...(parsed.data.timezone !== undefined ? { timezone: parsed.data.timezone || null } : {}),
      },
      select: { defaultStorageProvider: true, timezone: true },
    });

    return NextResponse.json({ success: true, ...updated });
  } catch (error) {
    console.error("PATCH /api/user/settings error:", error);
    return NextResponse.json({ error: "Failed to update settings." }, { status: 500 });
  }
}
