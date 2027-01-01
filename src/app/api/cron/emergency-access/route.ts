import { timingSafeEqual } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

import { createAuditLog } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";

function isAuthorized(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") || "";
  if (!expected || expected.length < 32 || !header.startsWith("Bearer ")) return false;
  const actual = Buffer.from(header.slice(7));
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const now = new Date();
    const dueGrants = await prisma.emergencyAccessGrant.findMany({
      where: {
        status: "PENDING",
        unlocksAt: { lte: now },
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        contact: { select: { id: true, name: true, email: true } },
      },
      take: 100,
    });

    let grantedCount = 0;

    for (const grant of dueGrants) {
      await prisma.$transaction(async (tx) => {
        const claimed = await tx.emergencyAccessGrant.updateMany({
          where: { id: grant.id, status: "PENDING" },
          data: { status: "GRANTED", resolvedAt: now },
        });
        if (claimed.count === 0) return;

        const membership = await tx.familyMembership.findUnique({
          where: { ownerId_memberId: { ownerId: grant.ownerId, memberId: grant.contactId } },
        });
        if (membership) {
          await tx.familyMembership.update({
            where: { id: membership.id },
            data: {
              shareDocuments: membership.shareDocuments || grant.grantDocuments,
              shareWealth: membership.shareWealth || grant.grantWealth,
              shareReminders: membership.shareReminders || grant.grantReminders,
              shareNotes: membership.shareNotes || grant.grantNotes,
              shareEmails: membership.shareEmails || grant.grantEmails,
            },
          });
        }

        const ownerLabel = grant.owner.name || grant.owner.email || "Vault owner";
        const contactLabel = grant.contact.name || grant.contact.email || "Emergency contact";

        await tx.notification.createMany({
          data: [
            {
              userId: grant.contactId,
              type: "SYSTEM",
              title: "Emergency Access Unlocked",
              message: `The waiting period elapsed. You now have read-only emergency access to ${ownerLabel}'s designated modules.`,
              actionUrl: "/planning-sharing/family",
            },
            {
              userId: grant.ownerId,
              type: "SYSTEM",
              title: "Emergency Access Activated",
              message: `Emergency access was automatically granted to ${contactLabel} after the waiting period elapsed.`,
              actionUrl: "/planning-sharing/family",
            },
          ],
        });

        grantedCount += 1;
      });

      await createAuditLog({
        userId: grant.ownerId,
        action: "EMERGENCY_ACCESS_AUTO_GRANTED",
        metadata: { grantId: grant.id, contactId: grant.contactId },
      });
    }

    return NextResponse.json({
      checked: dueGrants.length,
      granted: grantedCount,
    });
  } catch (error) {
    console.error("GET /api/cron/emergency-access error:", error);
    return NextResponse.json({ error: "Emergency access cron failed." }, { status: 500 });
  }
}
