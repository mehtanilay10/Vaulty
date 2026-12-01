import { checkDocumentAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export async function validateLinkedDocumentId(
  userId: string,
  rawDocumentId: unknown,
): Promise<{ ok: true; documentId: string | null } | { ok: false; status: number; error: string }> {
  if (rawDocumentId === undefined) {
    return { ok: true, documentId: null };
  }
  if (rawDocumentId === null || rawDocumentId === "") {
    return { ok: true, documentId: null };
  }
  if (
    typeof rawDocumentId !== "string" ||
    rawDocumentId.trim().length === 0 ||
    rawDocumentId.length > 128
  ) {
    return { ok: false, status: 400, error: "Invalid document reference." };
  }

  const documentId = rawDocumentId.trim();
  const access = await checkDocumentAccess(userId, documentId);
  if (!access.hasAccess) {
    return { ok: false, status: 403, error: "You do not have access to the linked document." };
  }

  return { ok: true, documentId };
}

export async function validateLinkedWealthAccountId(
  userId: string,
  rawAccountId: unknown,
): Promise<
  { ok: true; wealthAccountId: string | null } | { ok: false; status: number; error: string }
> {
  if (rawAccountId === undefined || rawAccountId === null || rawAccountId === "") {
    return { ok: true, wealthAccountId: null };
  }
  if (
    typeof rawAccountId !== "string" ||
    rawAccountId.trim().length === 0 ||
    rawAccountId.length > 128
  ) {
    return { ok: false, status: 400, error: "Invalid wealth account reference." };
  }

  const wealthAccountId = rawAccountId.trim();
  const account = await prisma.wealthAccount.findFirst({
    where: { id: wealthAccountId, ownerId: userId },
    select: { id: true },
  });

  if (!account) {
    return { ok: false, status: 404, error: "Linked wealth account not found." };
  }

  return { ok: true, wealthAccountId };
}
