import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";

const DesignateSchema = z
  .object({
    contactId: z.string().min(1).max(128),
    waitingPeriodDays: z.number().int().min(1).max(30).default(7),
    grantDocuments: z.boolean().default(true),
    grantWealth: z.boolean().default(true),
    grantReminders: z.boolean().default(true),
    grantNotes: z.boolean().default(false),
    grantEmails: z.boolean().default(false),
  })
  .strict();

const TransitionSchema = z
  .object({
    id: z.string().min(1).max(128),
    action: z.enum(["request", "deny", "approve", "cancel"]),
    requestNote: z.string().trim().max(500).optional(),
  })
  .strict();

const DeleteSchema = z
  .object({
    id: z.string().min(1).max(128),
  })
  .strict();

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  image: true,
} as const;

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [outgoing, incoming] = await Promise.all([
      prisma.emergencyAccessGrant.findMany({
        where: { ownerId: user.id },
        include: { contact: { select: USER_SELECT } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.emergencyAccessGrant.findMany({
        where: { contactId: user.id },
        include: { owner: { select: USER_SELECT } },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ outgoing, incoming });
  } catch (error) {
    console.error("GET /api/family/emergency error:", error);
    return NextResponse.json({ error: "Failed to load emergency access." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.emergencyAccess,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const parsed = DesignateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid emergency contact payload." }, { status: 400 });
    }

    const { contactId, ...settings } = parsed.data;
    if (contactId === user.id) {
      return NextResponse.json(
        { error: "You cannot designate yourself as an emergency contact." },
        { status: 400 },
      );
    }

    const membership = await prisma.familyMembership.findUnique({
      where: { ownerId_memberId: { ownerId: user.id, memberId: contactId } },
      select: { id: true },
    });
    if (!membership) {
      return NextResponse.json(
        { error: "Emergency contact must be an active family member." },
        { status: 404 },
      );
    }

    const grant = await prisma.emergencyAccessGrant.upsert({
      where: { ownerId_contactId: { ownerId: user.id, contactId } },
      create: {
        ownerId: user.id,
        contactId,
        ...settings,
      },
      update: {
        ...settings,
      },
      include: { contact: { select: USER_SELECT } },
    });

    await createAuditLog({
      userId: user.id,
      action: "EMERGENCY_CONTACT_SAVED",
      metadata: { grantId: grant.id, contactId, waitingPeriodDays: settings.waitingPeriodDays },
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
    });

    return NextResponse.json({ grant }, { status: 201 });
  } catch (error) {
    console.error("POST /api/family/emergency error:", error);
    return NextResponse.json({ error: "Failed to save emergency contact." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.emergencyAccess,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const parsed = TransitionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid emergency access action." }, { status: 400 });
    }

    const { id, action, requestNote } = parsed.data;
    const grant = await prisma.emergencyAccessGrant.findUnique({
      where: { id },
      include: {
        owner: { select: USER_SELECT },
        contact: { select: USER_SELECT },
      },
    });

    if (!grant) {
      return NextResponse.json({ error: "Emergency access grant not found." }, { status: 404 });
    }

    const now = new Date();

    if (action === "request") {
      if (grant.contactId !== user.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (grant.status === "PENDING" || grant.status === "GRANTED") {
        return NextResponse.json(
          { error: "Emergency access is already pending or granted." },
          { status: 409 },
        );
      }

      const unlocksAt = new Date(now.getTime() + grant.waitingPeriodDays * 86_400_000);
      const updated = await prisma.emergencyAccessGrant.update({
        where: { id: grant.id },
        data: {
          status: "PENDING",
          requestedAt: now,
          unlocksAt,
          resolvedAt: null,
          requestNote: requestNote || null,
        },
        include: { owner: { select: USER_SELECT } },
      });

      const contactLabel = grant.contact.name || grant.contact.email || "A family contact";
      await prisma.notification.create({
        data: {
          userId: grant.ownerId,
          type: "SYSTEM",
          title: "Urgent: Emergency Access Requested",
          message: `${contactLabel} requested emergency access to your vault. Review and deny before ${unlocksAt.toLocaleDateString()} if you are available.`,
          actionUrl: "/planning-sharing/family",
        },
      });

      await createAuditLog({
        userId: user.id,
        action: "EMERGENCY_ACCESS_REQUESTED",
        metadata: { grantId: grant.id, ownerId: grant.ownerId, unlocksAt: unlocksAt.toISOString() },
        ipAddress: extractIpAddress(req),
        userAgent: extractUserAgent(req),
      });

      return NextResponse.json({ grant: updated });
    }

    if (action === "cancel") {
      if (grant.contactId !== user.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (grant.status !== "PENDING") {
        return NextResponse.json({ error: "No pending request to cancel." }, { status: 409 });
      }

      const updated = await prisma.emergencyAccessGrant.update({
        where: { id: grant.id },
        data: { status: "CANCELLED", resolvedAt: now },
        include: { owner: { select: USER_SELECT } },
      });

      return NextResponse.json({ grant: updated });
    }

    if (action === "deny") {
      if (grant.ownerId !== user.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (grant.status !== "PENDING") {
        return NextResponse.json({ error: "No pending request to deny." }, { status: 409 });
      }

      const updated = await prisma.emergencyAccessGrant.update({
        where: { id: grant.id },
        data: { status: "DENIED", resolvedAt: now },
        include: { contact: { select: USER_SELECT } },
      });

      await prisma.notification.create({
        data: {
          userId: grant.contactId,
          type: "SYSTEM",
          title: "Emergency Access Request Denied",
          message: `${grant.owner.name || grant.owner.email || "The vault owner"} denied your emergency access request.`,
          actionUrl: "/planning-sharing/family",
        },
      });

      await createAuditLog({
        userId: user.id,
        action: "EMERGENCY_ACCESS_DENIED",
        metadata: { grantId: grant.id },
        ipAddress: extractIpAddress(req),
        userAgent: extractUserAgent(req),
      });

      return NextResponse.json({ grant: updated });
    }

    // action === "approve"
    if (grant.ownerId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextGrant = await tx.emergencyAccessGrant.update({
        where: { id: grant.id },
        data: { status: "GRANTED", resolvedAt: now },
        include: { contact: { select: USER_SELECT } },
      });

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

      return nextGrant;
    });

    await prisma.notification.create({
      data: {
        userId: grant.contactId,
        type: "SYSTEM",
        title: "Emergency Access Granted",
        message: `${grant.owner.name || grant.owner.email || "The vault owner"} granted you emergency read-only access.`,
        actionUrl: "/planning-sharing/family",
      },
    });

    await createAuditLog({
      userId: user.id,
      action: "EMERGENCY_ACCESS_GRANTED",
      metadata: { grantId: grant.id },
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
    });

    return NextResponse.json({ grant: updated });
  } catch (error) {
    console.error("PATCH /api/family/emergency error:", error);
    return NextResponse.json({ error: "Failed to update emergency access." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.emergencyAccess,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const parsed = DeleteSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid grant id is required." }, { status: 400 });
    }

    const grant = await prisma.emergencyAccessGrant.findUnique({
      where: { id: parsed.data.id },
      select: { id: true, ownerId: true },
    });
    if (!grant || grant.ownerId !== user.id) {
      return NextResponse.json({ error: "Emergency access grant not found." }, { status: 404 });
    }

    await prisma.emergencyAccessGrant.delete({ where: { id: grant.id } });

    await createAuditLog({
      userId: user.id,
      action: "EMERGENCY_CONTACT_REMOVED",
      metadata: { grantId: grant.id },
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/family/emergency error:", error);
    return NextResponse.json({ error: "Failed to remove emergency contact." }, { status: 500 });
  }
}
