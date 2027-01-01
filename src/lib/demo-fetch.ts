import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

import {
  answerDemoQuestion,
  buildFoldersWithCounts,
  DEMO_VAULT_ID,
  type DemoFolderRecord,
  type DemoReminderCategory,
  type DemoReminderRecord,
  type DemoReminderRecurrence,
  type DemoStore,
} from "@/lib/demo-data";
import {
  type FolderTemplatePack,
  resolveFolderTemplatePack,
  resolveFolderTemplates,
} from "@/lib/folder-templates";
import type { McpScope, McpTokenRecord } from "@/lib/mcp/scopes";
import { getBalanceDelta } from "@/lib/wealth";
import type { DocumentWithRelations, WealthAccountDTO, WealthTransactionDTO } from "@/types";
import type { AppCredential, BankCredential } from "@/types/credentials";
import type { NotePageItem } from "@/types/notes";

type DemoStoreUpdater = (updater: (prev: DemoStore) => DemoStore) => void;

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function parseJsonBody(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body) return {};
  if (typeof init.body === "string") {
    try {
      const parsed = JSON.parse(init.body);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

function toAscii(text: string): string {
  return text.replace(/[^\x20-\x7E\n]/g, " ");
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = toAscii(text)
    .replace(/\*\*|`/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if ((current ? `${current} ${word}` : word).length > maxChars) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildDemoDocumentPdf(doc: DocumentWithRelations): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);

  let y = 785;
  page.drawText("VAULTY INTERACTIVE SANDBOX DOCUMENT", {
    x: 48,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.28, 0.35, 0.45),
  });
  y -= 24;

  page.drawText(toAscii(doc.name), {
    x: 48,
    y,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.1, 0.14),
  });
  y -= 22;

  const metaLine = [
    `Folder: ${doc.folder?.name || "Unfiled"}`,
    doc.expiryDate ? `Expiry: ${new Date(doc.expiryDate).toISOString().slice(0, 10)}` : null,
    `Size: ${Math.max(1, Math.round(doc.sizeBytes / 1024))} KB`,
  ]
    .filter(Boolean)
    .join("   |   ");

  page.drawText(toAscii(metaLine), {
    x: 48,
    y,
    size: 10,
    font: fontRegular,
    color: rgb(0.35, 0.4, 0.48),
  });
  y -= 18;

  page.drawLine({
    start: { x: 48, y },
    end: { x: 547, y },
    thickness: 1,
    color: rgb(0.84, 0.86, 0.9),
  });
  y -= 28;

  const drawSection = (heading: string, content: string | null | undefined) => {
    if (!content) return;
    page.drawText(heading, {
      x: 48,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.12, 0.15, 0.2),
    });
    y -= 18;
    for (const line of wrapLines(content, 82)) {
      if (y < 60) break;
      page.drawText(line, {
        x: 48,
        y,
        size: 10.5,
        font: fontRegular,
        color: rgb(0.2, 0.23, 0.29),
      });
      y -= 15;
    }
    y -= 14;
  };

  drawSection("AI SUMMARY", doc.aiProcessing?.summaryMarkdown);
  drawSection("PLAIN-LANGUAGE NOTES", doc.aiProcessing?.interpretationMarkdown);
  drawSection("EXTRACTED TEXT SNAPSHOT", doc.aiProcessing?.extractedText);

  page.drawText(
    "Sample document synthesized locally in browser memory — never stored on a server.",
    {
      x: 48,
      y: 42,
      size: 9,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.56),
    },
  );

  return pdf.save();
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${randomHex(6)}`;
}

function getDemoPathAndParams(input: RequestInfo | URL): {
  pathname: string;
  searchParams: URLSearchParams;
  method: string;
  isApi: boolean;
} | null {
  try {
    const rawUrl =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const base = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const parsed = new URL(rawUrl, base);
    if (!parsed.pathname.startsWith("/api/")) {
      return null;
    }
    return {
      pathname: parsed.pathname,
      searchParams: parsed.searchParams,
      method: "GET",
      isApi: true,
    };
  } catch {
    return null;
  }
}

export function createDemoFetchHandler(getStore: () => DemoStore, updateStore: DemoStoreUpdater) {
  return async function handleDemoFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response | null> {
    const parsed = getDemoPathAndParams(input);
    if (!parsed) return null;

    const method = (
      init?.method || (typeof input !== "string" && !(input instanceof URL) ? input.method : "GET")
    ).toUpperCase();
    const { pathname, searchParams } = parsed;
    const store = getStore();

    // Google Drive status
    if (pathname === "/api/integrations/google-drive/status" && method === "GET") {
      return jsonResponse({
        connection: { status: store.driveConnected ? "CONNECTED" : "DISCONNECTED" },
      });
    }

    // Notifications
    if (pathname === "/api/notifications") {
      if (method === "GET") {
        const notifications = store.notifications.map((n) => ({
          id: n.id,
          type:
            n.type === "DOCUMENT_EXPIRY"
              ? "DOCUMENT_EXPIRY"
              : n.type === "PAYMENT_DUE"
                ? "WEALTH_PAYMENT_DUE"
                : "FOLDER_SHARED",
          title: n.title,
          message: n.message,
          actionUrl: n.link,
          read: n.isRead,
          createdAt: n.createdAt,
        }));
        return jsonResponse({
          notifications,
          unreadCount: notifications.filter((n) => !n.read).length,
        });
      }
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const markAll = Boolean(body.all || body.markAllRead);
        const targetId =
          typeof body.notificationId === "string"
            ? body.notificationId
            : typeof body.id === "string"
              ? body.id
              : null;
        updateStore((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            markAll || n.id === targetId ? { ...n, isRead: true } : n,
          ),
        }));
        return jsonResponse({ ok: true });
      }
    }

    // CommandPalette Omni Search
    if (pathname === "/api/search/omni" && method === "GET") {
      const q = (searchParams.get("q") || "").trim().toLowerCase();
      const limit = Math.min(20, Math.max(1, Number(searchParams.get("limit")) || 5));

      const documents = store.documents
        .filter(
          (d) =>
            !q ||
            d.name.toLowerCase().includes(q) ||
            (d.aiProcessing?.extractedText || "").toLowerCase().includes(q) ||
            (d.folder?.name || "").toLowerCase().includes(q),
        )
        .slice(0, limit)
        .map((d) => ({
          id: d.id,
          title: d.name,
          subtitle: d.folder?.name || "Unfiled",
          url: `/my-vault/documents/${d.id}`,
          type: "document" as const,
          meta: "Document",
        }));

      const folders = store.folders
        .filter((f) => !q || f.name.toLowerCase().includes(q))
        .slice(0, limit)
        .map((f) => ({
          id: f.id,
          title: f.name,
          subtitle: "Folder",
          url: `/my-vault/folders/${f.id}`,
          type: "folder" as const,
          meta: "Folder",
        }));

      const wealth = store.accounts
        .filter(
          (a) =>
            !q ||
            a.name.toLowerCase().includes(q) ||
            (a.bankName || "").toLowerCase().includes(q) ||
            a.type.toLowerCase().includes(q),
        )
        .slice(0, limit)
        .map((a) => ({
          id: a.id,
          title: a.name,
          subtitle: `${a.currency} ${Number(a.currentBalance).toLocaleString("en-IN")}`,
          url: `/my-vault/wealth/accounts/${a.id}`,
          type: "wealth" as const,
          meta: a.type.replace(/_/g, " "),
        }));

      const transactions = store.transactions
        .filter(
          (t) =>
            !q ||
            t.description.toLowerCase().includes(q) ||
            (t.category || "").toLowerCase().includes(q),
        )
        .slice(0, limit)
        .map((t) => ({
          id: t.id,
          title: t.description,
          subtitle: `${t.currency} ${Number(t.amount).toLocaleString("en-IN")}`,
          url: `/my-vault/wealth/accounts/${t.accountId}`,
          type: "transaction" as const,
          meta: t.type,
        }));

      const credentials = [...store.appCredentials, ...store.bankCredentials]
        .filter((c) => {
          const labels = store.credentialSearchLabels?.[c.id];
          const displayName = labels?.name || c.name;
          const displayUser = labels?.username || c.username;
          return (
            !q || displayName.toLowerCase().includes(q) || displayUser.toLowerCase().includes(q)
          );
        })
        .slice(0, limit)
        .map((c) => {
          const labels = store.credentialSearchLabels?.[c.id];
          return {
            id: c.id,
            title: labels?.name || (c.name.startsWith("{") ? "Encrypted credential" : c.name),
            subtitle:
              labels?.username || (c.username.startsWith("{") ? "Protected login" : c.username),
            url: "/my-vault/credentials",
            type: "credential" as const,
            meta: c.type,
          };
        });

      const reminders = store.reminders
        .filter((r) => !q || r.title.toLowerCase().includes(q))
        .slice(0, limit)
        .map((r) => ({
          id: r.id,
          title: r.title,
          subtitle: new Date(r.dueAt).toLocaleDateString(),
          url: "/planning-sharing/reminders",
          type: "reminder" as const,
          meta: r.category,
        }));

      const notes = store.notes
        .filter(
          (n) =>
            !n.isArchived &&
            (!q ||
              n.title.toLowerCase().includes(q) ||
              (n.content || "").toLowerCase().includes(q)),
        )
        .slice(0, limit)
        .map((n) => ({
          id: n.id,
          title: n.title,
          subtitle: n.isPinned ? "Pinned Note" : "Note",
          url: "/my-vault/notes",
          type: "note" as const,
          meta: "Note",
        }));

      return jsonResponse({
        results: {
          documents,
          folders,
          wealth,
          transactions,
          credentials,
          reminders,
          notes,
        },
        suggestions: [],
      });
    }

    // Onboarding checklist dismiss
    if (pathname === "/api/user/onboarding" && method === "POST") {
      const body = await parseJsonBody(init);
      const completedAt = body.completed === false ? null : new Date().toISOString();
      updateStore((prev) => ({
        ...prev,
        onboardingCompletedAt: completedAt,
        user: {
          ...prev.user,
          onboardingCompletedAt: completedAt ? new Date(completedAt) : null,
        },
      }));
      return jsonResponse({ onboardingCompletedAt: completedAt });
    }

    // Folders & Templates
    if (pathname === "/api/folders/templates" && method === "POST") {
      const body = await parseJsonBody(init);
      const ids = Array.isArray(body.templateIds)
        ? body.templateIds.filter((v): v is string => typeof v === "string")
        : undefined;
      const pack =
        body.pack === "global" ||
        body.pack === "uae" ||
        body.pack === "india" ||
        body.pack === "all"
          ? (body.pack as FolderTemplatePack)
          : undefined;
      const { templates } = ids
        ? resolveFolderTemplates(ids)
        : pack
          ? { templates: resolveFolderTemplatePack(pack) }
          : resolveFolderTemplates(undefined);
      const existingNames = new Set(store.folders.map((f) => f.name.trim().toLowerCase()));
      const now = new Date();
      const created: DemoFolderRecord[] = [];
      let skippedCount = 0;
      for (const t of templates) {
        if (existingNames.has(t.name.trim().toLowerCase())) {
          skippedCount += 1;
          continue;
        }
        created.push({
          id: makeId("demo-folder"),
          name: t.name,
          ownerId: store.user.id,
          parentId: null,
          storageProvider: "GOOGLE_DRIVE",
          storageFolderId: makeId("gd-folder"),
          createdAt: now,
          updatedAt: now,
        });
      }
      if (created.length > 0) {
        updateStore((prev) => ({
          ...prev,
          folders: [...prev.folders, ...created],
        }));
      }
      return jsonResponse(
        {
          createdCount: created.length,
          skippedCount,
          folders: created,
        },
        201,
      );
    }

    if (pathname === "/api/folders") {
      if (method === "GET") {
        return jsonResponse({ folders: buildFoldersWithCounts(store) });
      }
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (!name) return jsonResponse({ error: "Folder name is required." }, 400);
        const now = new Date();
        const folder: DemoFolderRecord = {
          id: makeId("demo-folder"),
          name,
          ownerId: store.user.id,
          parentId: typeof body.parentId === "string" && body.parentId ? body.parentId : null,
          storageProvider: "GOOGLE_DRIVE",
          storageFolderId: makeId("gd-folder"),
          createdAt: now,
          updatedAt: now,
        };
        updateStore((prev) => ({ ...prev, folders: [...prev.folders, folder] }));
        return jsonResponse({ folder }, 201);
      }
    }

    const folderIdMatch = pathname.match(/^\/api\/folders\/([^/]+)$/);
    if (folderIdMatch) {
      const folderId = folderIdMatch[1];
      const folder = store.folders.find((f) => f.id === folderId);
      if (!folder) return jsonResponse({ error: "Folder not found." }, 404);
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const name =
          typeof body.name === "string" && body.name.trim() ? body.name.trim() : folder.name;
        const updated: DemoFolderRecord = { ...folder, name, updatedAt: new Date() };
        updateStore((prev) => ({
          ...prev,
          folders: prev.folders.map((f) => (f.id === folderId ? updated : f)),
          documents: prev.documents.map((d) =>
            d.folderId === folderId && d.folder ? { ...d, folder: { ...d.folder, name } } : d,
          ),
        }));
        return jsonResponse({ folder: updated });
      }
      if (method === "DELETE") {
        updateStore((prev) => ({
          ...prev,
          folders: prev.folders.filter((f) => f.id !== folderId),
          documents: prev.documents.filter((d) => d.folderId !== folderId),
        }));
        return jsonResponse({ success: true });
      }
    }

    // Documents
    if (pathname === "/api/documents") {
      if (method === "GET") {
        const folderId = searchParams.get("folderId");
        const query = (searchParams.get("search") || "").trim().toLowerCase();
        const filtered = store.documents.filter((d) => {
          if (folderId && d.folderId !== folderId) return false;
          if (
            query &&
            !d.name.toLowerCase().includes(query) &&
            !(d.aiProcessing?.extractedText || "").toLowerCase().includes(query)
          ) {
            return false;
          }
          return true;
        });
        return jsonResponse({
          documents: filtered,
          total: filtered.length,
          hasMore: false,
        });
      }
      if (method === "POST") {
        const targetFolder = store.folders[0];
        const now = new Date();
        const id = makeId("demo-doc");
        const newDoc: DocumentWithRelations = {
          id,
          name: "Uploaded_Sample_Document.pdf",
          thumbnailUrl: null,
          mimeType: "application/pdf",
          sizeBytes: 340_000,
          folderId: targetFolder?.id || "demo-folder-identity-travel",
          ownerId: store.user.id,
          storageProvider: "GOOGLE_DRIVE",
          storageFileId: makeId("gd-file"),
          storageParentId: targetFolder?.storageFolderId || null,
          storageModifiedAt: now,
          storageChecksum: "sha256-demo-upload",
          storageVersion: "1",
          storageWebViewLink: null,
          storageStatus: "ACTIVE",
          googleDriveSummaryFileId: null,
          googleDriveTextFileId: null,
          googleDriveInterpretationFileId: null,
          expiryDate: null,
          lastOpenedAt: now,
          createdAt: now,
          updatedAt: now,
          folder: targetFolder
            ? { id: targetFolder.id, name: targetFolder.name, parent: null }
            : null,
          tags: [],
          aiProcessing: {
            id: `ai-${id}`,
            documentId: id,
            status: "COMPLETED",
            extractedText: "SAMPLE UPLOADED DOCUMENT · SANDBOX MODE",
            summaryMarkdown: "Sample PDF added inside your interactive browser sandbox.",
            interpretationMarkdown:
              "Sign in with Google Drive to upload real encrypted files and trigger Gemini AI extraction.",
            extractedMetadata: {},
            processedAt: now,
          },
          owner: { id: store.user.id, name: store.user.name, email: store.user.email, image: null },
          wealthAccounts: [],
          wealthTransactions: [],
          reminders: [],
          shareLinks: [],
        };
        updateStore((prev) => ({ ...prev, documents: [newDoc, ...prev.documents] }));
        return jsonResponse({ document: newDoc }, 201);
      }
    }

    const docFileMatch = pathname.match(/^\/api\/documents\/([^/]+)\/file$/);
    if (docFileMatch && method === "GET") {
      const doc = store.documents.find((d) => d.id === docFileMatch[1]);
      if (!doc) return jsonResponse({ error: "Document not found." }, 404);
      const bytes = await buildDemoDocumentPdf(doc);
      return new Response(Buffer.from(bytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${doc.name}"`,
        },
      });
    }

    const docAiMatch = pathname.match(/^\/api\/documents\/([^/]+)\/(ai-retry|reprocess)$/);
    if (docAiMatch && method === "POST") {
      const doc = store.documents.find((d) => d.id === docAiMatch[1]);
      if (!doc) return jsonResponse({ error: "Document not found." }, 404);
      return jsonResponse({ document: doc, status: "COMPLETED" });
    }

    const docIdMatch = pathname.match(/^\/api\/documents\/([^/]+)$/);
    if (docIdMatch) {
      const docId = docIdMatch[1];
      const doc = store.documents.find((d) => d.id === docId);
      if (!doc) return jsonResponse({ error: "Document not found." }, 404);
      if (method === "GET") {
        return jsonResponse({ document: doc });
      }
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const name =
          typeof body.name === "string" && body.name.trim() ? body.name.trim() : doc.name;
        const folderId =
          typeof body.folderId === "string" && body.folderId ? body.folderId : doc.folderId;
        const nextFolder = store.folders.find((f) => f.id === folderId);
        const expiryDate =
          body.expiryDate === null
            ? null
            : typeof body.expiryDate === "string" && body.expiryDate
              ? new Date(body.expiryDate)
              : doc.expiryDate;
        const updated: DocumentWithRelations = {
          ...doc,
          name,
          folderId,
          folder: nextFolder
            ? { id: nextFolder.id, name: nextFolder.name, parent: null }
            : doc.folder,
          expiryDate,
          updatedAt: new Date(),
        };
        updateStore((prev) => ({
          ...prev,
          documents: prev.documents.map((d) => (d.id === docId ? updated : d)),
        }));
        return jsonResponse({ document: updated });
      }
      if (method === "DELETE") {
        updateStore((prev) => ({
          ...prev,
          documents: prev.documents.filter((d) => d.id !== docId),
        }));
        return jsonResponse({ success: true });
      }
    }

    // Wealth Accounts & Transactions
    if (pathname === "/api/wealth/accounts") {
      if (method === "GET") {
        return jsonResponse({ accounts: store.accounts });
      }
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (!name) return jsonResponse({ error: "Account name is required." }, 400);
        const nowIso = new Date().toISOString();
        const account: WealthAccountDTO = {
          id: makeId("demo-acc"),
          name,
          type: typeof body.type === "string" ? body.type : "SAVINGS_ACCOUNT",
          status: typeof body.status === "string" ? body.status : "ACTIVE",
          bankName: typeof body.bankName === "string" ? body.bankName : null,
          provider: typeof body.provider === "string" ? body.provider : null,
          accountNumber: typeof body.accountNumber === "string" ? body.accountNumber : null,
          currentBalance: Number(body.currentBalance) || 0,
          currency: typeof body.currency === "string" ? body.currency : "INR",
          dueDate: typeof body.dueDate === "number" ? body.dueDate : null,
          interestRate: typeof body.interestRate === "number" ? body.interestRate : null,
          category: typeof body.category === "string" ? body.category : "Core",
          createdAt: nowIso,
          updatedAt: nowIso,
          transactions: [],
          linkedDocuments: [],
          reminders: [],
          _count: { transactions: 0 },
        };
        updateStore((prev) => ({ ...prev, accounts: [account, ...prev.accounts] }));
        return jsonResponse({ account }, 201);
      }
    }

    const wealthAccMatch = pathname.match(/^\/api\/wealth\/accounts\/([^/]+)$/);
    if (wealthAccMatch) {
      const accountId = wealthAccMatch[1];
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account) return jsonResponse({ error: "Account not found." }, 404);
      if (method === "GET") {
        const accountTxs = store.transactions.filter((t) => t.accountId === accountId);
        return jsonResponse({ account: { ...account, transactions: accountTxs } });
      }
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const updated: WealthAccountDTO = {
          ...account,
          name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : account.name,
          status: typeof body.status === "string" ? body.status : account.status,
          currentBalance:
            body.currentBalance !== undefined
              ? Number(body.currentBalance) || 0
              : account.currentBalance,
          bankName: typeof body.bankName === "string" ? body.bankName : account.bankName,
          provider: typeof body.provider === "string" ? body.provider : account.provider,
          notes: typeof body.notes === "string" ? body.notes : account.notes,
          updatedAt: new Date().toISOString(),
        };
        updateStore((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) => (a.id === accountId ? updated : a)),
        }));
        return jsonResponse({ account: updated });
      }
      if (method === "DELETE") {
        updateStore((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== accountId),
          transactions: prev.transactions.filter((t) => t.accountId !== accountId),
        }));
        return jsonResponse({ success: true });
      }
    }

    if (pathname === "/api/wealth/transactions" && method === "POST") {
      const body = await parseJsonBody(init);
      const accountId = typeof body.accountId === "string" ? body.accountId : "";
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account) return jsonResponse({ error: "Account not found." }, 404);
      const txId = makeId("demo-tx");
      const txType = typeof body.type === "string" ? body.type : "DEPOSIT";
      const amount = Number(body.amount) || 0;
      const dateStr =
        typeof body.date === "string" && body.date ? body.date : new Date().toISOString();
      const newTx: WealthTransactionDTO = {
        id: txId,
        accountId,
        type: txType,
        amount,
        currency: account.currency,
        description:
          typeof body.description === "string" && body.description.trim()
            ? body.description.trim()
            : txType,
        date: dateStr,
        balanceAfter: Number(account.currentBalance),
        category: typeof body.category === "string" ? body.category : null,
        account: { id: account.id, name: account.name, type: account.type },
      };

      const delta = getBalanceDelta(account.type, txType, amount);
      const nextBalance = Number(account.currentBalance || 0) + delta;
      newTx.balanceAfter = nextBalance;
      const refreshedAccountTxs: WealthTransactionDTO[] = [
        newTx,
        ...store.transactions.filter((t) => t.accountId === accountId),
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      updateStore((prev) => ({
        ...prev,
        transactions: [
          ...prev.transactions.filter((t) => t.accountId !== accountId),
          ...refreshedAccountTxs,
        ],
        accounts: prev.accounts.map((a) =>
          a.id === accountId
            ? {
                ...a,
                currentBalance: nextBalance,
                transactions: refreshedAccountTxs,
                _count: { transactions: refreshedAccountTxs.length },
              }
            : a,
        ),
      }));
      return jsonResponse({ transaction: newTx }, 201);
    }

    // Wealth Analytics & Brokers
    if (pathname === "/api/wealth/analytics" && method === "GET") {
      const currency = (searchParams.get("currency") || "INR").toUpperCase();
      const now = new Date();
      const points = Array.from({ length: 6 }, (_, idx) => {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - idx), 1));
        const factor = 0.84 + idx * 0.032;
        const activeFinancialNetWorth = store.accounts
          .filter(
            (a) =>
              a.status === "ACTIVE" &&
              a.currency === currency &&
              !["REAL_ESTATE", "GOLD", "SILVER", "JEWELLERY", "VEHICLE", "COLLECTIBLE"].includes(
                a.type,
              ),
          )
          .reduce(
            (sum, a) =>
              sum +
              (["CREDIT_CARD", "LOAN"].includes(a.type)
                ? -Number(a.currentBalance || 0)
                : Number(a.currentBalance || 0)),
            0,
          );
        return {
          month: d.toISOString().slice(0, 7),
          label: d.toLocaleDateString("en-US", { month: "short" }),
          netWorth: Math.round(activeFinancialNetWorth * (idx === 5 ? 1 : factor)),
        };
      });

      const spendingMap = new Map<string, { amount: number; count: number }>();
      let spendingTotal = 0;
      for (const tx of store.transactions) {
        if (tx.currency !== currency) continue;
        if (!["WITHDRAWAL", "PURCHASE", "FEE", "PAYMENT"].includes(tx.type)) continue;
        const cat = tx.category || "General";
        const amt = Number(tx.amount) || 0;
        const prev = spendingMap.get(cat) ?? { amount: 0, count: 0 };
        spendingMap.set(cat, { amount: prev.amount + amt, count: prev.count + 1 });
        spendingTotal += amt;
      }

      return jsonResponse({
        netWorth: [{ currency, points }],
        spending: {
          currency,
          total: spendingTotal,
          categories: [...spendingMap.entries()].map(([category, v]) => ({
            category,
            amount: v.amount,
            count: v.count,
          })),
        },
        recurring: [
          {
            key: "demo-rec-rent",
            description: "Indiranagar Apartment Rent",
            accountName: "HDFC Salary Savings",
            currency,
            averageAmount: 52000,
            occurrences: 6,
            intervalDays: 30,
            frequency: "MONTHLY",
            nextExpectedDate: new Date(
              Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 5),
            ).toISOString(),
          },
          {
            key: "demo-rec-sip",
            description: "Nifty 50 Index SIP",
            accountName: "Zerodha Equity & MF",
            currency,
            averageAmount: 25000,
            occurrences: 6,
            intervalDays: 30,
            frequency: "MONTHLY",
            nextExpectedDate: new Date(
              Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 10),
            ).toISOString(),
          },
        ],
        xirr: [
          {
            accountId: "demo-acc-stocks",
            accountName: "Zerodha Equity & MF",
            type: "STOCK_PORTFOLIO",
            currency,
            xirrPercent: 14.2,
          },
          {
            accountId: "demo-acc-ppf",
            accountName: "Public Provident Fund",
            type: "PPF",
            currency,
            xirrPercent: 7.1,
          },
        ],
      });
    }

    if (pathname === "/api/integrations/brokers" && method === "GET") {
      return jsonResponse({ connections: [] });
    }

    // Passwords & Authenticators
    if (pathname === "/api/passwords/audit" && method === "POST") {
      const body = await parseJsonBody(init);
      const credId = typeof body.credentialId === "string" ? body.credentialId : "";
      const nowIso = new Date().toISOString();
      updateStore((prev) => ({
        ...prev,
        appCredentials: prev.appCredentials.map((c) =>
          c.id === credId ? { ...c, lastAccessedAt: nowIso } : c,
        ),
        bankCredentials: prev.bankCredentials.map((c) =>
          c.id === credId ? { ...c, lastAccessedAt: nowIso } : c,
        ),
      }));
      return jsonResponse({ lastAccessedAt: nowIso });
    }

    if (pathname === "/api/passwords/app") {
      if (method === "GET") {
        return jsonResponse({ credentials: store.appCredentials });
      }
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const nowIso = new Date().toISOString();
        const entry: AppCredential = {
          id: makeId("demo-cred"),
          vaultId: DEMO_VAULT_ID,
          type: "APP",
          name: typeof body.name === "string" ? body.name : "New Credential",
          username: typeof body.username === "string" ? body.username : "",
          url: typeof body.url === "string" ? body.url : null,
          password: typeof body.password === "string" ? body.password : null,
          totpSecret: typeof body.totpSecret === "string" ? body.totpSecret : null,
          isFavorite: Boolean(body.isFavorite),
          icon: typeof body.icon === "string" ? body.icon : null,
          iconColor: typeof body.iconColor === "string" ? body.iconColor : null,
          createdAt: nowIso,
          updatedAt: nowIso,
          lastAccessedAt: nowIso,
        };
        updateStore((prev) => ({
          ...prev,
          appCredentials: [entry, ...prev.appCredentials],
        }));
        return jsonResponse({ credential: entry }, 201);
      }
    }

    if (pathname === "/api/passwords/bank") {
      if (method === "GET") {
        return jsonResponse({ credentials: store.bankCredentials });
      }
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const nowIso = new Date().toISOString();
        const entry: BankCredential = {
          id: makeId("demo-bank"),
          vaultId: DEMO_VAULT_ID,
          type: "BANK",
          name: typeof body.name === "string" ? body.name : "New Bank Login",
          username: typeof body.username === "string" ? body.username : "",
          netbankPassword: typeof body.netbankPassword === "string" ? body.netbankPassword : null,
          atmPin: typeof body.atmPin === "string" ? body.atmPin : null,
          upiPin: typeof body.upiPin === "string" ? body.upiPin : null,
          mobileAppPin: typeof body.mobileAppPin === "string" ? body.mobileAppPin : null,
          mobileTransactionPin:
            typeof body.mobileTransactionPin === "string" ? body.mobileTransactionPin : null,
          totpSecret: typeof body.totpSecret === "string" ? body.totpSecret : null,
          isFavorite: Boolean(body.isFavorite),
          icon: typeof body.icon === "string" ? body.icon : null,
          iconColor: typeof body.iconColor === "string" ? body.iconColor : null,
          createdAt: nowIso,
          updatedAt: nowIso,
          lastAccessedAt: nowIso,
        };
        updateStore((prev) => ({
          ...prev,
          bankCredentials: [entry, ...prev.bankCredentials],
        }));
        return jsonResponse({ credential: entry }, 201);
      }
    }

    const appOrBankCredMatch = pathname.match(/^\/api\/passwords\/(app|bank)\/([^/]+)$/);
    if (appOrBankCredMatch) {
      const credType = appOrBankCredMatch[1];
      const credId = appOrBankCredMatch[2];
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const nowIso = new Date().toISOString();
        let updatedEntry: AppCredential | BankCredential | null = null;
        updateStore((prev) => ({
          ...prev,
          appCredentials:
            credType === "app"
              ? prev.appCredentials.map((c) => {
                  if (c.id !== credId) return c;
                  updatedEntry = { ...c, ...body, type: "APP", updatedAt: nowIso } as AppCredential;
                  return updatedEntry;
                })
              : prev.appCredentials,
          bankCredentials:
            credType === "bank"
              ? prev.bankCredentials.map((c) => {
                  if (c.id !== credId) return c;
                  updatedEntry = {
                    ...c,
                    ...body,
                    type: "BANK",
                    updatedAt: nowIso,
                  } as BankCredential;
                  return updatedEntry;
                })
              : prev.bankCredentials,
        }));
        return jsonResponse({ credential: updatedEntry ?? { id: credId } });
      }
      if (method === "DELETE") {
        updateStore((prev) => ({
          ...prev,
          appCredentials:
            credType === "app"
              ? prev.appCredentials.filter((c) => c.id !== credId)
              : prev.appCredentials,
          bankCredentials:
            credType === "bank"
              ? prev.bankCredentials.filter((c) => c.id !== credId)
              : prev.bankCredentials,
        }));
        return jsonResponse({ success: true });
      }
    }

    if (pathname === "/api/passwords") {
      if (method === "GET") {
        return jsonResponse({
          appCredentials: store.appCredentials,
          bankCredentials: store.bankCredentials,
        });
      }
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const type = body.type === "BANK" ? "BANK" : "APP";
        const nowIso = new Date().toISOString();
        const id = makeId(type === "BANK" ? "demo-bank" : "demo-cred");
        const base = {
          id,
          vaultId: DEMO_VAULT_ID,
          name: typeof body.name === "string" ? body.name : "New Credential",
          username: typeof body.username === "string" ? body.username : "",
          url: typeof body.url === "string" ? body.url : null,
          password: typeof body.password === "string" ? body.password : null,
          netbankPassword: typeof body.netbankPassword === "string" ? body.netbankPassword : null,
          atmPin: typeof body.atmPin === "string" ? body.atmPin : null,
          upiPin: typeof body.upiPin === "string" ? body.upiPin : null,
          mobileAppPin: typeof body.mobileAppPin === "string" ? body.mobileAppPin : null,
          mobileTransactionPin:
            typeof body.mobileTransactionPin === "string" ? body.mobileTransactionPin : null,
          totpSecret: typeof body.totpSecret === "string" ? body.totpSecret : null,
          isFavorite: Boolean(body.isFavorite),
          icon: typeof body.icon === "string" ? body.icon : null,
          iconColor: typeof body.iconColor === "string" ? body.iconColor : null,
          createdAt: nowIso,
          updatedAt: nowIso,
          lastAccessedAt: nowIso,
        };
        if (type === "BANK") {
          const entry: BankCredential = { ...base, type: "BANK" };
          updateStore((prev) => ({
            ...prev,
            bankCredentials: [entry, ...prev.bankCredentials],
          }));
          return jsonResponse({ credential: entry }, 201);
        }
        const entry: AppCredential = { ...base, type: "APP" };
        updateStore((prev) => ({
          ...prev,
          appCredentials: [entry, ...prev.appCredentials],
        }));
        return jsonResponse({ credential: entry }, 201);
      }
    }

    const credMatch = pathname.match(/^\/api\/passwords\/([^/]+)$/);
    if (credMatch) {
      const credId = credMatch[1];
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const nowIso = new Date().toISOString();
        let found: AppCredential | BankCredential | null = null;
        updateStore((prev) => ({
          ...prev,
          appCredentials: prev.appCredentials.map((c) => {
            if (c.id !== credId) return c;
            found = {
              ...c,
              ...body,
              type: "APP",
              updatedAt: nowIso,
            } as AppCredential;
            return found;
          }),
          bankCredentials: prev.bankCredentials.map((c) => {
            if (c.id !== credId) return c;
            found = {
              ...c,
              ...body,
              type: "BANK",
              updatedAt: nowIso,
            } as BankCredential;
            return found;
          }),
        }));
        return jsonResponse({ credential: found ?? { id: credId } });
      }
      if (method === "DELETE") {
        updateStore((prev) => ({
          ...prev,
          appCredentials: prev.appCredentials.filter((c) => c.id !== credId),
          bankCredentials: prev.bankCredentials.filter((c) => c.id !== credId),
        }));
        return jsonResponse({ success: true });
      }
    }

    // Reminders
    if (pathname === "/api/reminders") {
      if (method === "GET") {
        return jsonResponse({ reminders: store.reminders });
      }
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const title = typeof body.title === "string" ? body.title.trim() : "";
        if (!title) return jsonResponse({ error: "Reminder title is required." }, 400);
        const reminder: DemoReminderRecord = {
          id: makeId("demo-rem"),
          title,
          description: typeof body.description === "string" ? body.description : null,
          category: (typeof body.category === "string"
            ? body.category
            : "PERSONAL") as DemoReminderCategory,
          dueAt: typeof body.dueAt === "string" ? body.dueAt : new Date().toISOString(),
          recurrence: (typeof body.recurrence === "string"
            ? body.recurrence
            : "NONE") as DemoReminderRecurrence,
          notifyDaysBefore: Array.isArray(body.notifyDaysBefore)
            ? body.notifyDaysBefore.filter((n): n is number => typeof n === "number")
            : [7, 1],
          notifyInApp: body.notifyInApp !== false,
          notifyByEmail: body.notifyByEmail !== false,
          isCompleted: false,
          documentId: typeof body.documentId === "string" ? body.documentId : null,
          wealthAccountId: typeof body.wealthAccountId === "string" ? body.wealthAccountId : null,
          document: null,
          wealthAccount: null,
          createdAt: new Date().toISOString(),
        };
        updateStore((prev) => ({ ...prev, reminders: [reminder, ...prev.reminders] }));
        return jsonResponse({ reminder }, 201);
      }
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const remId = typeof body.id === "string" ? body.id : "";
        const existing = store.reminders.find((r) => r.id === remId);
        if (!existing) return jsonResponse({ error: "Reminder not found." }, 404);
        const updated: DemoReminderRecord = {
          ...existing,
          isCompleted:
            typeof body.completed === "boolean"
              ? body.completed
              : typeof body.isCompleted === "boolean"
                ? body.isCompleted
                : existing.isCompleted,
          dueAt: typeof body.dueAt === "string" ? body.dueAt : existing.dueAt,
          title: typeof body.title === "string" ? body.title : existing.title,
          description:
            body.description === null || typeof body.description === "string"
              ? (body.description as string | null)
              : existing.description,
        };
        updateStore((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) => (r.id === remId ? updated : r)),
        }));
        return jsonResponse({ reminder: updated });
      }
    }

    const remMatch = pathname.match(/^\/api\/reminders\/([^/]+)$/);
    if (remMatch) {
      const remId = remMatch[1];
      const existing = store.reminders.find((r) => r.id === remId);
      if (!existing) return jsonResponse({ error: "Reminder not found." }, 404);
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const updated: DemoReminderRecord = {
          ...existing,
          title: typeof body.title === "string" ? body.title : existing.title,
          description:
            body.description === null || typeof body.description === "string"
              ? (body.description as string | null)
              : existing.description,
          category:
            typeof body.category === "string"
              ? (body.category as DemoReminderCategory)
              : existing.category,
          dueAt: typeof body.dueAt === "string" ? body.dueAt : existing.dueAt,
          recurrence:
            typeof body.recurrence === "string"
              ? (body.recurrence as DemoReminderRecurrence)
              : existing.recurrence,
          isCompleted:
            typeof body.isCompleted === "boolean" ? body.isCompleted : existing.isCompleted,
        };
        updateStore((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) => (r.id === remId ? updated : r)),
        }));
        return jsonResponse({ reminder: updated });
      }
      if (method === "DELETE") {
        updateStore((prev) => ({
          ...prev,
          reminders: prev.reminders.filter((r) => r.id !== remId),
        }));
        return jsonResponse({ success: true });
      }
    }

    // Notes
    if (pathname === "/api/notes") {
      if (method === "GET") {
        return jsonResponse({ notes: store.notes.filter((n) => !n.isArchived) });
      }
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const nowIso = new Date().toISOString();
        const note: NotePageItem = {
          id: makeId("demo-note"),
          userId: store.user.id,
          title: typeof body.title === "string" && body.title.trim() ? body.title : "Untitled Page",
          content: typeof body.content === "string" ? body.content : "",
          todos: Array.isArray(body.todos) ? (body.todos as NotePageItem["todos"]) : [],
          images: [],
          color: typeof body.color === "string" ? body.color : null,
          isPinned: Boolean(body.isPinned),
          isArchived: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        updateStore((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
        return jsonResponse({ note }, 201);
      }
    }

    const noteMatch = pathname.match(/^\/api\/notes\/([^/]+)$/);
    if (noteMatch) {
      const noteId = noteMatch[1];
      const existing = store.notes.find((n) => n.id === noteId);
      if (!existing) return jsonResponse({ error: "Note not found." }, 404);
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        const updated: NotePageItem = {
          ...existing,
          title: typeof body.title === "string" ? body.title : existing.title,
          content:
            body.content === null || typeof body.content === "string"
              ? (body.content as string | null)
              : existing.content,
          todos: Array.isArray(body.todos) ? (body.todos as NotePageItem["todos"]) : existing.todos,
          color:
            body.color === null || typeof body.color === "string"
              ? (body.color as string | null)
              : existing.color,
          isPinned: typeof body.isPinned === "boolean" ? body.isPinned : existing.isPinned,
          isArchived: typeof body.isArchived === "boolean" ? body.isArchived : existing.isArchived,
          updatedAt: new Date().toISOString(),
        };
        updateStore((prev) => ({
          ...prev,
          notes: prev.notes.map((n) => (n.id === noteId ? updated : n)),
        }));
        return jsonResponse({ note: updated });
      }
      if (method === "DELETE") {
        updateStore((prev) => ({
          ...prev,
          notes: prev.notes.filter((n) => n.id !== noteId),
        }));
        return jsonResponse({ success: true });
      }
    }

    // Chat Q&A + Agent Command Center
    const chatMessagesMatch = pathname.match(/^\/api\/chat\/([^/]+)\/messages$/);
    if (chatMessagesMatch && method === "GET") {
      const sid = chatMessagesMatch[1];
      const msgs = (store.chatMessages[sid] || []).map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        referencedDocs: m.citedDocuments,
        steps: m.steps || [],
        actions: m.actions || [],
        createdAt: m.createdAt,
      }));
      return jsonResponse({ messages: msgs });
    }

    if (pathname === "/api/chat" && method === "POST") {
      const body = await parseJsonBody(init);
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message) return jsonResponse({ error: "Message is required." }, 400);
      const docId = typeof body.documentId === "string" ? body.documentId : null;
      const wantsStream = Boolean(body.stream);
      const sid =
        typeof body.sessionId === "string" && body.sessionId ? body.sessionId : makeId("demo-chat");
      const reply = answerDemoQuestion(docId, message);
      const nowIso = new Date().toISOString();
      const runId = makeId("demo-run");

      const steps = [
        {
          id: makeId("step"),
          toolName: "search_documents",
          label: "Hybrid Search Documents",
          kind: "read" as const,
          status: "completed" as const,
          summary: `Matched ${reply.citedDocs.length} document(s) in vault`,
          durationMs: 36,
        },
        ...(message.toLowerCase().match(/cash|card|wealth|due|audit|ejari|passport/)
          ? [
              {
                id: makeId("step"),
                toolName: "get_expiring_items",
                label: "Check Expiring Items & Dues",
                kind: "read" as const,
                status: "completed" as const,
                summary: `Cross-checked ${store.reminders.length} reminders and active accounts`,
                durationMs: 24,
              },
            ]
          : []),
      ];

      const shouldProposeAction = /remind|checklist|plan|audit|ejari|passport/i.test(message);
      const actions = shouldProposeAction
        ? [
            {
              id: makeId("demo-action"),
              runId,
              toolName: "create_reminder",
              title: "Reminder: Follow up on Vaulty Agent insight",
              description: `Create a scheduled reminder based on: "${message.slice(0, 60)}"`,
              args: {
                title: message.toLowerCase().includes("ejari")
                  ? "Renew Dubai Ejari Contract"
                  : "Follow up on Passport / Policy",
                description: reply.answer.slice(0, 140),
                category: "DOCUMENT",
                dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
              },
              risk: "LOW" as const,
              status: store.agentAutoApproveLowRisk
                ? ("EXECUTED" as const)
                : ("PENDING_APPROVAL" as const),
            },
          ]
        : [];

      updateStore((prev) => {
        const exists = prev.chatSessions.some((s) => s.id === sid);
        const sessions = exists
          ? prev.chatSessions.map((s) => (s.id === sid ? { ...s, updatedAt: nowIso } : s))
          : [{ id: sid, title: message.slice(0, 48), updatedAt: nowIso }, ...prev.chatSessions];
        const existingMsgs = prev.chatMessages[sid] || [];
        return {
          ...prev,
          agentActions: [...actions, ...prev.agentActions],
          chatSessions: sessions,
          chatMessages: {
            ...prev.chatMessages,
            [sid]: [
              ...existingMsgs,
              { id: makeId("msg"), role: "user", content: message, createdAt: nowIso },
              {
                id: makeId("msg"),
                role: "assistant",
                content: reply.answer,
                citedDocuments: reply.citedDocs,
                steps,
                actions,
                createdAt: nowIso,
              },
            ],
          },
        };
      });

      if (wantsStream) {
        const encoder = new TextEncoder();
        const events = [
          { type: "run_started", runId, sessionId: sid },
          ...steps.map((step) => ({ type: "step", step })),
          ...actions.map((action) => ({ type: "action", action })),
          { type: "sources", referencedDocs: reply.citedDocs },
          { type: "token", text: reply.answer },
          {
            type: "done",
            result: {
              runId,
              sessionId: sid,
              missionType: "CHAT",
              status: actions.some((a) => a.status === "PENDING_APPROVAL")
                ? "AWAITING_APPROVAL"
                : "COMPLETED",
              response: reply.answer,
              referencedDocs: reply.citedDocs,
              steps,
              actions,
              durationMs: 68,
            },
          },
        ];
        const bodyStream = new ReadableStream({
          start(controller) {
            for (const ev of events) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
            }
            controller.close();
          },
        });
        return new Response(bodyStream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        });
      }

      return jsonResponse({
        sessionId: sid,
        response: reply.answer,
        referencedDocs: reply.citedDocs,
        runId,
        steps,
        actions,
      });
    }

    if (pathname === "/api/agent/missions" && method === "GET") {
      return jsonResponse({
        autoApproveLowRisk: store.agentAutoApproveLowRisk,
        pendingActions: store.agentActions.filter((a) => a.status === "PENDING_APPROVAL"),
        runs: store.agentRuns,
      });
    }

    if (pathname === "/api/agent/missions" && method === "PATCH") {
      const body = await parseJsonBody(init);
      const nextVal = Boolean(body.autoApproveLowRisk);
      updateStore((prev) => ({ ...prev, agentAutoApproveLowRisk: nextVal }));
      return jsonResponse({ autoApproveLowRisk: nextVal });
    }

    if (pathname === "/api/agent/missions" && method === "POST") {
      const body = await parseJsonBody(init);
      const missionId = typeof body.missionId === "string" ? body.missionId : "life_admin_audit";
      const runId = makeId("demo-run");
      const nowIso = new Date().toISOString();

      const steps = [
        {
          id: makeId("step"),
          toolName: "get_expiring_items",
          label: "Scan Expiring Documents & Dues",
          kind: "read" as const,
          status: "completed" as const,
          summary: `Inspected ${store.documents.length} documents and ${store.reminders.length} reminders`,
          durationMs: 38,
        },
        {
          id: makeId("step"),
          toolName: "get_wealth_summary",
          label: "Analyze Multi-Currency Liquidity",
          kind: "read" as const,
          status: "completed" as const,
          summary: `Verified ${store.accounts.length} active accounts & assets`,
          durationMs: 26,
        },
      ];

      const actionId = makeId("demo-action");
      const actionTitle =
        missionId === "cashflow_guardian"
          ? "Reminder: Clear HDFC Regalia Card before Day 12"
          : missionId === "renewal_orchestrator"
            ? "Checklist Note: Passport & UAE Ejari Renewal Pack"
            : missionId === "subscription_detective"
              ? "Reminder: Review Annual Prime Renewal (INR 1,499)"
              : missionId === "uae_relocation_compliance"
                ? "Checklist Note: UAE & Visa Compliance Pack"
                : missionId === "tax_readiness_pack"
                  ? "Checklist Note: Tax & Audit Readiness Pack"
                  : missionId === "family_emergency_readiness"
                    ? "Checklist Note: Family Emergency Continuity Plan"
                    : missionId === "investment_portfolio_pulse"
                      ? "Reminder: Quarterly Zerodha & PPF Review"
                      : "Checklist Note: 30-Day Life-Admin Action Plan";

      const isNoteTool =
        missionId === "life_admin_audit" ||
        missionId === "renewal_orchestrator" ||
        missionId === "uae_relocation_compliance" ||
        missionId === "tax_readiness_pack" ||
        missionId === "family_emergency_readiness";

      const action = {
        id: actionId,
        runId,
        toolName: isNoteTool ? "create_note_checklist" : "create_reminder",
        title: actionTitle,
        description:
          "Generated autonomously by Vaulty Agent across your encrypted vault and ledger.",
        args: isNoteTool
          ? {
              title: actionTitle.replace("Checklist Note: ", ""),
              content:
                "## Autonomous Action Checklist\n- Renew **Passport_Renewal_2026.pdf** (18d left)\n- Renew **UAE_Ejari_Dubai_Marina.pdf** (24d left)\n- Verify **ITR / PPF** and family continuity links",
              todos: [
                "Book passport biometric slot (6-month rule)",
                "Send 90-day Ejari renewal confirmation",
                "Verify DEWA premise 394-01928-4 & family access",
              ],
            }
          : {
              title: actionTitle.replace("Reminder: ", ""),
              description: "Scheduled via Vaulty Agent Mission",
              category: missionId === "subscription_detective" ? "SUBSCRIPTION" : "PAYMENT",
              dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10),
            },
        risk: "LOW" as const,
        status: store.agentAutoApproveLowRisk
          ? ("EXECUTED" as const)
          : ("PENDING_APPROVAL" as const),
      };

      const responseMap: Record<string, string> = {
        life_admin_audit:
          "## 30-Day Life-Admin Audit\n- **Urgent Expiries:** `Passport_Renewal_2026.pdf` (18 days) & `UAE_Ejari_Dubai_Marina.pdf` (24 days).\n- **Payment Due:** `Regalia Credit Card` (INR 38,400 due day 12).\n- **Pending Email Sync:** 2 utility/subscription notices ready to review.",
        cashflow_guardian:
          "## Bill & Cashflow Guardian\n- **INR Liquid Cash:** `INR 4,85,200` in HDFC Salary Savings.\n- **Upcoming Liabilities:** `Regalia Credit Card` (`INR 38,400` due day 12) — **100% covered** with 12.6x liquidity buffer.\n- **UAE Commitment:** Ejari contract (`AED 92,000/yr`) up for renewal in 24 days.",
        renewal_orchestrator:
          "## Renewal Plan: Passport & UAE Ejari\n1. Book passport biometric renewal immediately (18 days remaining).\n2. Confirm Dubai Marina Ejari renewal terms (`12026048192`) and link updated DEWA account.\n3. Scan renewed PDFs directly in Vaulty Camera Scanner.",
        subscription_detective:
          "## Subscription & Spend Detective\n- Scanned recent ledger & email detections.\n- Flagged **Amazon Prime Annual Renewal** (`INR 1,499` in 11 days) and **BESCOM Electricity Bill** (`INR 2,340` in 6 days).",
        uae_relocation_compliance:
          "## UAE & Visa Compliance Check\n- **Ejari Contract:** `12026048192` expires in **24 days** (DEWA premise `394-01928-4`).\n- **Passport Rule Alert:** Passport `Z4829104` expires in **18 days** — renew before residency/travel to satisfy the 6-month validity threshold.",
        tax_readiness_pack:
          "## Tax & Audit Readiness Pack\n- Located `AY2026_27_ITR_Acknowledgement.pdf` and `Public Provident Fund` (`INR 6,15,000`).\n- Ready to bundle health policy (`HLT-2026-99412`) and rent receipts into your filing checklist.",
        family_emergency_readiness:
          "## Family Emergency Readiness\n- Checked household sharing coverage: **Documents** & **Notes** shared with spouse.\n- Emergency binder note and offline recovery key verified.",
        investment_portfolio_pulse:
          "## Investment & Broker Pulse\n- **Zerodha Equity & MF:** `INR 12,40,000` active portfolio.\n- **PPF Maturity Tracked:** `INR 6,15,000` @ 7.1% interest.",
      };

      const finalResponse = responseMap[missionId] || responseMap.life_admin_audit;
      const runRecord = {
        id: runId,
        missionType: missionId,
        goal: `Autonomous Mission: ${missionId}`,
        status:
          action.status === "PENDING_APPROVAL"
            ? ("AWAITING_APPROVAL" as const)
            : ("COMPLETED" as const),
        finalResponse,
        steps,
        actions: [action],
        createdAt: nowIso,
      };

      updateStore((prev) => ({
        ...prev,
        agentRuns: [runRecord, ...prev.agentRuns],
        agentActions: [action, ...prev.agentActions],
      }));

      return jsonResponse({
        runId,
        missionType: missionId,
        status: runRecord.status,
        response: finalResponse,
        referencedDocs: [
          { id: "demo-doc-passport", name: "Passport_Renewal_2026.pdf" },
          { id: "demo-doc-ejari", name: "UAE_Ejari_Dubai_Marina.pdf" },
        ],
        steps,
        actions: [action],
        durationMs: 64,
      });
    }

    const agentActionMatch = pathname.match(/^\/api\/agent\/actions\/([^/]+)$/);
    if (agentActionMatch && method === "POST") {
      const actionId = agentActionMatch[1];
      const body = await parseJsonBody(init);
      const decision = body.decision === "reject" ? "reject" : "approve";
      const target = store.agentActions.find((a) => a.id === actionId);
      if (!target) return jsonResponse({ error: "Action not found." }, 404);

      const nextStatus = decision === "approve" ? ("EXECUTED" as const) : ("REJECTED" as const);
      const updatedAction = {
        ...target,
        status: nextStatus,
        executedAt: decision === "approve" ? new Date().toISOString() : null,
      };

      updateStore((prev) => {
        const nextReminders = [...prev.reminders];
        const nextNotes = [...prev.notes];

        if (decision === "approve") {
          if (target.toolName === "create_reminder") {
            const args = target.args || {};
            nextReminders.unshift({
              id: makeId("demo-rem"),
              title: String(args.title || target.title),
              description: typeof args.description === "string" ? args.description : null,
              category: (args.category as DemoReminderCategory) || "DOCUMENT",
              dueAt: new Date(
                typeof args.dueAt === "string" ? args.dueAt : Date.now() + 7 * 86_400_000,
              ).toISOString(),
              recurrence: "NONE",
              notifyDaysBefore: [7, 1, 0],
              notifyInApp: true,
              notifyByEmail: false,
              isCompleted: false,
              createdAt: new Date().toISOString(),
            });
          } else if (target.toolName === "create_note_checklist") {
            const args = target.args || {};
            const todosRaw = Array.isArray(args.todos) ? args.todos : [];
            nextNotes.unshift({
              id: makeId("demo-note"),
              userId: prev.user.id,
              title: String(args.title || target.title),
              content: String(args.content || ""),
              todos: todosRaw.map((t, idx) => ({
                id: `todo-${idx}`,
                text: String(t),
                completed: false,
              })),
              images: [],
              color: null,
              isPinned: true,
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          }
        }

        return {
          ...prev,
          reminders: nextReminders,
          notes: nextNotes,
          agentActions: prev.agentActions.map((a) => (a.id === actionId ? updatedAction : a)),
          agentRuns: prev.agentRuns.map((r) => ({
            ...r,
            actions: r.actions.map((a) => (a.id === actionId ? updatedAction : a)),
          })),
        };
      });

      return jsonResponse({ action: updatedAction });
    }

    if (pathname === "/api/agent/mcp-tokens") {
      if (method === "GET") {
        return jsonResponse({ tokens: store.mcpTokens });
      }
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (!name) return jsonResponse({ error: "Token name is required." }, 400);
        const scopes = Array.isArray(body.scopes)
          ? (body.scopes.filter((s) => typeof s === "string") as McpScope[])
          : (["documents:read"] as McpScope[]);
        const days = typeof body.expiresInDays === "number" ? body.expiresInDays : null;
        const nowIso = new Date().toISOString();
        const plaintext = `vlt_mcp_demo_${randomHex(24)}`;
        const record: McpTokenRecord = {
          id: makeId("demo-mcp"),
          name,
          tokenPrefix: plaintext.slice(0, 14),
          scopes,
          expiresAt: days ? new Date(Date.now() + days * 86_400_000).toISOString() : null,
          lastUsedAt: null,
          lastUsedIp: null,
          revokedAt: null,
          createdAt: nowIso,
        };
        updateStore((prev) => ({ ...prev, mcpTokens: [record, ...prev.mcpTokens] }));
        return jsonResponse({ token: plaintext, record }, 201);
      }
    }

    const mcpTokenDeleteMatch = pathname.match(/^\/api\/agent\/mcp-tokens\/([^/]+)$/);
    if (mcpTokenDeleteMatch && method === "DELETE") {
      const tokenId = mcpTokenDeleteMatch[1];
      updateStore((prev) => ({
        ...prev,
        mcpTokens: prev.mcpTokens.map((t) =>
          t.id === tokenId ? { ...t, revokedAt: new Date().toISOString() } : t,
        ),
      }));
      return jsonResponse({ success: true });
    }

    const chatDeleteMatch = pathname.match(/^\/api\/chat\/([^/]+)$/);
    if (chatDeleteMatch && method === "DELETE") {
      const sid = chatDeleteMatch[1];
      updateStore((prev) => {
        const rest = { ...prev.chatMessages };
        delete rest[sid];
        return {
          ...prev,
          chatSessions: prev.chatSessions.filter((s) => s.id !== sid),
          chatMessages: rest,
        };
      });
      return jsonResponse({ success: true });
    }

    // Family sharing
    if (pathname === "/api/family" && method === "GET") {
      return jsonResponse({ overview: store.family });
    }

    if (pathname === "/api/family/invitations" && method === "POST") {
      const body = await parseJsonBody(init);
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!email) return jsonResponse({ error: "Email is required." }, 400);
      const nowIso = new Date().toISOString();
      const invite = {
        id: makeId("demo-fam-invite"),
        email,
        status: "PENDING" as const,
        shareDocuments: Boolean(body.shareDocuments),
        shareWealth: Boolean(body.shareWealth),
        shareCredentials: Boolean(body.shareCredentials),
        shareReminders: Boolean(body.shareReminders),
        shareNotes: Boolean(body.shareNotes),
        shareEmails: Boolean(body.shareEmails),
        expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        respondedAt: null,
        createdAt: nowIso,
        inviteUrl: null,
      };
      updateStore((prev) => ({
        ...prev,
        family: {
          ...prev.family,
          sentInvitations: [invite, ...prev.family.sentInvitations],
        },
      }));
      return jsonResponse({ invitation: invite }, 201);
    }

    const famMemberMatch = pathname.match(/^\/api\/family\/members\/([^/]+)$/);
    if (famMemberMatch) {
      const id = famMemberMatch[1];
      if (method === "PATCH") {
        const body = await parseJsonBody(init);
        updateStore((prev) => ({
          ...prev,
          family: {
            ...prev.family,
            ownedMemberships: prev.family.ownedMemberships.map((m) =>
              m.id === id
                ? {
                    ...m,
                    shareDocuments:
                      typeof body.shareDocuments === "boolean"
                        ? body.shareDocuments
                        : m.shareDocuments,
                    shareWealth:
                      typeof body.shareWealth === "boolean" ? body.shareWealth : m.shareWealth,
                    shareCredentials:
                      typeof body.shareCredentials === "boolean"
                        ? body.shareCredentials
                        : m.shareCredentials,
                    shareReminders:
                      typeof body.shareReminders === "boolean"
                        ? body.shareReminders
                        : m.shareReminders,
                    shareNotes:
                      typeof body.shareNotes === "boolean" ? body.shareNotes : m.shareNotes,
                    updatedAt: new Date().toISOString(),
                  }
                : m,
            ),
          },
        }));
        return jsonResponse({ ok: true });
      }
      if (method === "DELETE") {
        updateStore((prev) => ({
          ...prev,
          family: {
            ...prev.family,
            ownedMemberships: prev.family.ownedMemberships.filter((m) => m.id !== id),
          },
        }));
        return jsonResponse({ ok: true });
      }
    }

    const famInviteMatch = pathname.match(/^\/api\/family\/invitations\/([^/]+)$/);
    if (famInviteMatch && method === "DELETE") {
      const id = famInviteMatch[1];
      updateStore((prev) => ({
        ...prev,
        family: {
          ...prev.family,
          sentInvitations: prev.family.sentInvitations.filter((i) => i.id !== id),
        },
      }));
      return jsonResponse({ ok: true });
    }

    if (pathname === "/api/integrations/gmail/imports" && method === "GET") {
      const now = Date.now();
      const savingsAcc = store.accounts.find((a) => a.type === "SAVINGS_ACCOUNT");
      const ccAcc = store.accounts.find((a) => a.type === "CREDIT_CARD");
      return jsonResponse({
        imports: [
          {
            id: "demo-email-tx-1",
            gmailMessageId: "demo-msg-tx-1",
            sourceProvider: "GMAIL",
            fromAddress: "alerts@hdfcbank.net",
            subject: "Alert: UPI payment of INR 1,840.00",
            bankName: "HDFC Bank",
            merchant: "Swiggy Instamart",
            description: "UPI Debit · Swiggy Instamart",
            amount: 1840,
            currency: "INR",
            type: "PURCHASE",
            referenceNumber: "UPI491827364512",
            date: new Date(now - 86_400_000).toISOString(),
            accountId: savingsAcc?.id ?? null,
            status: "PENDING",
            aiConfidence: 0.96,
            aiReason: "Matched HDFC Bank savings debit alert",
          },
          {
            id: "demo-email-tx-2",
            gmailMessageId: "demo-msg-tx-2",
            sourceProvider: "GMAIL",
            fromAddress: "cards@hdfcbank.net",
            subject: "Regalia Card spent INR 6,450.00 at Indigo",
            bankName: "HDFC Bank",
            merchant: "IndiGo Airlines",
            description: "IndiGo Airlines Flight Booking",
            amount: 6450,
            currency: "INR",
            type: "PURCHASE",
            referenceNumber: "CC8821049",
            date: new Date(now - 3 * 86_400_000).toISOString(),
            accountId: ccAcc?.id ?? null,
            status: "PENDING",
            aiConfidence: 0.93,
            aiReason: "Matched HDFC Regalia Credit Card alert",
          },
        ],
      });
    }

    if (pathname === "/api/integrations/email/documents" && method === "GET") {
      const now = Date.now();
      return jsonResponse({
        documents: [
          {
            id: "demo-email-doc-1",
            emailMessageId: "demo-msg-doc-1",
            sourceProvider: "GMAIL",
            fromAddress: "care@hdfcergo.com",
            subject: "Your Motor Insurance Renewal Policy Schedule",
            receivedAt: new Date(now - 2 * 86_400_000).toISOString(),
            documentTitle: "Motor Insurance Renewal Schedule 2026-27",
            documentType: "Insurance Policy",
            filename: "Motor_Policy_KA03MN4821.pdf",
            mimeType: "application/pdf",
            fileSizeBytes: 642_000,
            extractedSummary: "Comprehensive motor renewal policy schedule.",
            expiryDate: new Date(now + 365 * 86_400_000).toISOString(),
            aiConfidence: 0.95,
            aiReason: "PDF policy attachment detected from insurer",
            status: "PENDING",
          },
          {
            id: "demo-email-doc-2",
            emailMessageId: "demo-msg-doc-2",
            sourceProvider: "FORWARDING",
            fromAddress: "billing@bescom.co.in",
            subject: "Monthly Electricity Bill Statement",
            receivedAt: new Date(now - 5 * 86_400_000).toISOString(),
            documentTitle: "BESCOM Electricity Bill — Dec 2026",
            documentType: "Utility Bill",
            filename: "BESCOM_Dec2026.pdf",
            mimeType: "application/pdf",
            fileSizeBytes: 218_000,
            extractedSummary: "Monthly residential electricity bill.",
            expiryDate: null,
            aiConfidence: 0.91,
            aiReason: "Utility statement attachment detected",
            status: "PENDING",
          },
        ],
      });
    }

    if (pathname === "/api/integrations/email/reminders" && method === "GET") {
      const now = Date.now();
      return jsonResponse({
        reminders: [
          {
            id: "demo-email-rem-1",
            emailMessageId: "demo-msg-rem-1",
            sourceProvider: "GMAIL",
            fromAddress: "billing@bescom.co.in",
            subject: "Electricity Bill Due — INR 2,340",
            receivedAt: new Date(now - 2 * 86_400_000).toISOString(),
            title: "Pay BESCOM Electricity Bill",
            description: "Account 44812091 — auto-detected from utility email",
            category: "PAYMENT",
            dueAt: new Date(now + 6 * 86_400_000).toISOString(),
            amount: 2340,
            currency: "INR",
            aiConfidence: 0.94,
            aiReason: "Detected utility bill due date",
            status: "PENDING",
          },
          {
            id: "demo-email-rem-2",
            emailMessageId: "demo-msg-rem-2",
            sourceProvider: "GMAIL",
            fromAddress: "no-reply@primevideo.in",
            subject: "Annual Prime Membership Renewal Notice",
            receivedAt: new Date(now - 4 * 86_400_000).toISOString(),
            title: "Amazon Prime Annual Renewal",
            description: "Auto-renewal scheduled unless cancelled",
            category: "SUBSCRIPTION",
            dueAt: new Date(now + 11 * 86_400_000).toISOString(),
            amount: 1499,
            currency: "INR",
            aiConfidence: 0.89,
            aiReason: "Detected subscription renewal notice",
            status: "PENDING",
          },
        ],
      });
    }

    // Safe fallback for any unhandled sandbox /api/* request
    return jsonResponse({ ok: true, demo: true });
  };
}
