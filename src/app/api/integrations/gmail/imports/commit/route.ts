import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { createAuditLog } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { commitEmailTransactionImports } from "@/lib/sync/email-import-services";

const commitItemSchema = z.object({
  candidateId: z.string().min(1, "Candidate ID is required."),
  accountId: z.string().min(1, "Account ID is required."),
});

const commitRequestSchema = z.object({
  items: z
    .array(commitItemSchema)
    .min(1, "Select between 1 and 100 transactions to import.")
    .max(100, "Select between 1 and 100 transactions to import."),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!validateCSRFRequest(req))
    return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });

  const rawBody = await req.json().catch(() => null);
  const parsed = commitRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message || "Select between 1 and 100 transactions to import.",
      },
      { status: 400 },
    );
  }

  const { items } = parsed.data;

  try {
    const { importedCount, skippedCount } = await commitEmailTransactionImports(user.id, items);

    const candidateIds = items.map((item) => item.candidateId);
    const candidates = await prisma.emailTransactionImport.findMany({
      where: { id: { in: candidateIds } },
      select: { sourceProvider: true },
    });

    await createAuditLog({
      userId: user.id,
      action: "EMAIL_TRANSACTION_IMPORT",
      metadata: {
        importedCount,
        skippedCount,
        sources: [...new Set(candidates.map((candidate) => candidate.sourceProvider))],
      },
    });
    return NextResponse.json({
      success: true,
      importedCount,
      skippedCount,
    });
  } catch (error) {
    console.error("POST /api/integrations/gmail/imports/commit error:", error);
    const message = error instanceof Error ? error.message : "Failed to import transactions.";
    const status = message.includes("Duplicate")
      ? 400
      : message.includes("no longer pending")
        ? 409
        : message.includes("unavailable")
          ? 404
          : message.includes("no longer active or available")
            ? 409
            : message.includes("matching currency")
              ? 400
              : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
