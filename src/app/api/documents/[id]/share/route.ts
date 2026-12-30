import { randomInt } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { readJsonRecord } from "@/lib/api-validation";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { checkDocumentAccess } from "@/lib/authz";
import {
  MAX_SHARE_EXPIRY_HOURS,
  MAX_SHARE_PASSWORD_LENGTH,
  MAX_SHARE_VIEWS,
  MIN_SHARE_PASSWORD_LENGTH,
  SHARE_PASSWORD_PATTERN,
} from "@/lib/constants";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";
import { hashSharePassword } from "@/lib/share-crypto";
import { getAppBaseUrl } from "@/lib/url";

function generateToken(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  // randomInt avoids the modulo bias of bytes % chars.length.
  return Array.from({ length: 32 }, () => chars[randomInt(chars.length)]).join("");
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.documentsShare,
    });
    if (rateLimited) return rateLimited;
    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }
    const access = await checkDocumentAccess(user.id, id);
    if (!access.isOwner) {
      return NextResponse.json(
        { error: "Only the document owner can create share links." },
        { status: 403 },
      );
    }

    const body = await readJsonRecord(req);
    if (!body) return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    const { expiresInHours, maxViews, password } = body;

    if (
      expiresInHours !== undefined &&
      expiresInHours !== null &&
      (typeof expiresInHours !== "number" ||
        !Number.isFinite(expiresInHours) ||
        expiresInHours <= 0 ||
        expiresInHours > MAX_SHARE_EXPIRY_HOURS)
    ) {
      return NextResponse.json(
        { error: `expiresInHours must be between 1 and ${MAX_SHARE_EXPIRY_HOURS}.` },
        { status: 400 },
      );
    }

    if (
      maxViews !== undefined &&
      maxViews !== null &&
      (typeof maxViews !== "number" ||
        !Number.isInteger(maxViews) ||
        maxViews <= 0 ||
        maxViews > MAX_SHARE_VIEWS)
    ) {
      return NextResponse.json(
        { error: `maxViews must be between 1 and ${MAX_SHARE_VIEWS}.` },
        { status: 400 },
      );
    }

    const hours =
      typeof expiresInHours === "number" && Number.isFinite(expiresInHours) && expiresInHours > 0
        ? expiresInHours
        : null;
    const views =
      typeof maxViews === "number" && Number.isInteger(maxViews) && maxViews > 0 ? maxViews : null;

    let sharePassword: string | null = null;
    if (password !== undefined && password !== null && password !== "") {
      if (
        typeof password !== "string" ||
        password.length < MIN_SHARE_PASSWORD_LENGTH ||
        password.length > MAX_SHARE_PASSWORD_LENGTH ||
        !SHARE_PASSWORD_PATTERN.test(password)
      ) {
        return NextResponse.json(
          {
            error: `Password must be ${MIN_SHARE_PASSWORD_LENGTH}-${MAX_SHARE_PASSWORD_LENGTH} characters and include at least one letter and one number.`,
          },
          { status: 400 },
        );
      }
      sharePassword = password;
    }

    const expiresAt = hours ? new Date(Date.now() + hours * 60 * 60 * 1000) : null;

    const token = generateToken();
    const hashedPassword = sharePassword ? hashSharePassword(sharePassword) : null;

    const shareLink = await prisma.shareLink.create({
      data: {
        documentId: id,
        token,
        password: hashedPassword,
        expiresAt,
        maxViews: views,
        createdBy: user.id,
      },
      select: {
        id: true,
        token: true,
        expiresAt: true,
        maxViews: true,
        viewCount: true,
        createdAt: true,
      },
    });

    const baseUrl = getAppBaseUrl();
    const shareUrl = `${baseUrl}/share/${shareLink.token}`;

    await createAuditLog({
      userId: user.id,
      action: "SHARE_LINK_CREATE",
      documentId: id,
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
      metadata: {
        shareLinkId: shareLink.id,
        hasPassword: !!sharePassword,
        expiresAt: shareLink.expiresAt?.toISOString() ?? null,
        maxViews: shareLink.maxViews,
      },
    });

    return NextResponse.json({
      success: true,
      shareLink: { ...shareLink, url: shareUrl, hasPassword: !!sharePassword },
    });
  } catch (error) {
    console.error("POST /api/documents/[id]/share error:", error);
    return NextResponse.json({ error: "Failed to create share link." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.documentsShare,
    });
    if (rateLimited) return rateLimited;
    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }
    const access = await checkDocumentAccess(user.id, id);
    if (!access.isOwner) {
      return NextResponse.json(
        { error: "Only the document owner can revoke share links." },
        { status: 403 },
      );
    }

    const body = await readJsonRecord(req);
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    if (!token || token.length > 128) {
      return NextResponse.json({ error: "A valid share link token is required." }, { status: 400 });
    }

    const link = await prisma.shareLink.findFirst({
      where: { documentId: id, createdBy: user.id, token },
      select: { id: true },
    });

    if (!link) {
      return NextResponse.json({ error: "Share link not found." }, { status: 404 });
    }

    await prisma.shareLink.delete({ where: { id: link.id } });

    await createAuditLog({
      userId: user.id,
      action: "SHARE_LINK_REVOKE",
      documentId: id,
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
      metadata: { shareLinkId: link.id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/documents/[id]/share error:", error);
    return NextResponse.json({ error: "Failed to revoke share links." }, { status: 500 });
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const access = await checkDocumentAccess(user.id, id);
    if (!access.isOwner) {
      return NextResponse.json(
        { error: "Only the document owner can view share links." },
        { status: 403 },
      );
    }

    const shareLinks = await prisma.shareLink.findMany({
      where: { documentId: id, createdBy: user.id },
      select: {
        id: true,
        token: true,
        password: true,
        expiresAt: true,
        maxViews: true,
        viewCount: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const baseUrl = getAppBaseUrl();
    const links = shareLinks.map((link) => ({
      id: link.id,
      token: link.token,
      expiresAt: link.expiresAt,
      maxViews: link.maxViews,
      viewCount: link.viewCount,
      isActive: link.isActive,
      createdAt: link.createdAt,
      url: `${baseUrl}/share/${link.token}`,
      hasPassword: !!link.password,
    }));

    return NextResponse.json({ shareLinks: links });
  } catch (error) {
    console.error("GET /api/documents/[id]/share error:", error);
    return NextResponse.json({ error: "Failed to fetch share links." }, { status: 500 });
  }
}
