import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authModule from "@/auth";
import * as csrfModule from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

import { GET, POST } from "./route";

vi.mock("@/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: vi.fn(),
}));

vi.mock("@/lib/cross-module-links", () => ({
  validateLinkedDocumentId: vi.fn().mockResolvedValue({ ok: true, documentId: null }),
  validateLinkedWealthAccountId: vi.fn().mockResolvedValue({ ok: true, wealthAccountId: null }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    reminder: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
  },
}));

describe("/api/reminders route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/reminders", () => {
    it("returns 401 when unauthorized", async () => {
      vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce(null);
      const res = await GET();
      expect(res.status).toBe(401);
    });

    it("returns active reminders and user notification preferences", async () => {
      vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({
        id: "user-1",
      } as never);
      vi.mocked(prisma.reminder.findMany).mockResolvedValueOnce([
        { id: "rem-1", title: "Renew Passport" },
      ] as never);
      vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
        reminderEmailsEnabled: true,
        reminderInAppEnabled: true,
      } as never);

      const res = await GET();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.reminders).toHaveLength(1);
      expect(json.preferences.reminderEmailsEnabled).toBe(true);
    });
  });

  describe("POST /api/reminders", () => {
    it("rejects invalid CSRF token with 403", async () => {
      vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "user-1" } as never);
      vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(false);

      const req = new NextRequest("http://localhost:3000/api/reminders", {
        method: "POST",
        body: JSON.stringify({}),
      });
      const res = await POST(req);
      expect(res.status).toBe(403);
    });

    it("validates payload and returns 400 for missing title or dueAt", async () => {
      vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "user-1" } as never);
      vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(true);

      const req = new NextRequest("http://localhost:3000/api/reminders", {
        method: "POST",
        body: JSON.stringify({ title: "" }),
      });
      const res = await POST(req);
      expect(res.status).toBe(400);
    });

    it("creates reminder and returns 201", async () => {
      vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "user-1" } as never);
      vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(true);
      vi.mocked(prisma.reminder.create).mockResolvedValueOnce({
        id: "rem-1",
        title: "Pay DEWA Bill",
        category: "PAYMENT",
      } as never);

      const req = new NextRequest("http://localhost:3000/api/reminders", {
        method: "POST",
        body: JSON.stringify({
          title: "Pay DEWA Bill",
          category: "PAYMENT",
          dueAt: "2027-01-15T00:00:00.000Z",
          recurrence: "MONTHLY",
        }),
      });
      const res = await POST(req);
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.reminder.id).toBe("rem-1");
    });
  });
});
