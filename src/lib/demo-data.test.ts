import { describe, expect, it } from "vitest";

import {
  answerDemoQuestion,
  buildDashboardProps,
  buildDocumentsOverviewProps,
  buildWealthSummaryAndBreakdown,
  createInitialDemoStore,
  DEMO_APP_CREDENTIALS,
  DEMO_DOCUMENTS,
  DEMO_FOLDERS,
  encryptDemoStoreCredentials,
} from "@/lib/demo-data";
import { buildDemoDocumentPdf, createDemoFetchHandler } from "@/lib/demo-fetch";
import { decryptEnvelopeWithKey, isEnvelopeEncryption } from "@/lib/envelope-crypto";
import {
  ALL_FOLDER_TEMPLATES,
  HOUSEHOLD_FOLDER_TEMPLATES,
  INDIA_LIFE_ADMIN_TEMPLATES,
  REGIONAL_LIFE_ADMIN_TEMPLATES,
  resolveFolderTemplatePack,
  resolveFolderTemplates,
} from "@/lib/folder-templates";
import { base32Decode } from "@/lib/totp";

describe("demo-data & folder-templates", () => {
  it("resolves all household folder templates by default and supports regional & India packs", () => {
    const all = resolveFolderTemplates();
    expect(all.invalidIds).toEqual([]);
    expect(all.templates).toHaveLength(HOUSEHOLD_FOLDER_TEMPLATES.length);

    const regional = resolveFolderTemplatePack("regional");
    expect(regional).toHaveLength(REGIONAL_LIFE_ADMIN_TEMPLATES.length);

    const india = resolveFolderTemplatePack("india");
    expect(india).toHaveLength(INDIA_LIFE_ADMIN_TEMPLATES.length);

    expect(resolveFolderTemplatePack("all")).toHaveLength(ALL_FOLDER_TEMPLATES.length);

    const partial = resolveFolderTemplates(["identity-travel", "bad-id"]);
    expect(partial.templates.map((t) => t.id)).toEqual(["identity-travel"]);
    expect(partial.invalidIds).toEqual(["bad-id"]);
  });

  it("uses valid Base32 TOTP secrets in demo credentials", () => {
    expect(DEMO_FOLDERS).toHaveLength(HOUSEHOLD_FOLDER_TEMPLATES.length);
    for (const cred of DEMO_APP_CREDENTIALS) {
      if (cred.totpSecret) {
        expect(() => base32Decode(cred.totpSecret!)).not.toThrow();
      }
    }
  });

  it("returns grounded citations for demo Q&A questions", () => {
    const reply = answerDemoQuestion(DEMO_DOCUMENTS[0].id, "When does my passport expire?");
    expect(reply.answer).toContain("18 days");
    expect(reply.citedDocs[0]?.id).toBe(DEMO_DOCUMENTS[0].id);
  });

  it("builds valid module props from initial DemoStore with physical assets separated", () => {
    const store = createInitialDemoStore();
    const dashboard = buildDashboardProps(store);
    const docsOverview = buildDocumentsOverviewProps(store);
    const wealth = buildWealthSummaryAndBreakdown(store);

    expect(dashboard.documents.total).toBe(store.documents.length);
    expect(docsOverview.myFolders).toHaveLength(store.folders.length);
    expect(wealth.summary.physicalAssetCount).toBe(2);
    expect(wealth.summary.accountCount).toBe(4);
    expect(wealth.summary.netWorth).toBeLessThan(10_000_000);
  });

  it("intercepts /api/* CRUD, omni search, and PDF synthesis in memory", async () => {
    let store = createInitialDemoStore();
    const handler = createDemoFetchHandler(
      () => store,
      (updater) => {
        store = updater(store);
      },
    );

    const searchRes = await handler("/api/search/omni?q=passport");
    expect(searchRes?.status).toBe(200);
    const searchJson = await searchRes?.json();
    expect(searchJson.results.documents[0].id).toBe("demo-doc-passport");

    const expectedNew = HOUSEHOLD_FOLDER_TEMPLATES.length - store.folders.length;
    const tplRes = await handler("/api/folders/templates", {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect(tplRes?.status).toBe(201);
    const tplJson = await tplRes?.json();
    expect(tplJson.createdCount).toBe(expectedNew);

    const remRes = await handler("/api/reminders", {
      method: "POST",
      body: JSON.stringify({ title: "Renew Car PUC", category: "PERSONAL" }),
    });
    expect(remRes?.status).toBe(201);
    expect(store.reminders[0].title).toBe("Renew Car PUC");

    const pdfBytes = await buildDemoDocumentPdf(store.documents[0]);
    expect(pdfBytes.byteLength).toBeGreaterThan(500);
    expect(new TextDecoder().decode(pdfBytes.slice(0, 5))).toBe("%PDF-");

    const externalRes = await handler("https://example.com/health");
    expect(externalRes).toBeNull();

    const analyticsRes = await handler("/api/wealth/analytics?currency=INR");
    expect(analyticsRes?.status).toBe(200);
    const analyticsJson = await analyticsRes?.json();
    expect(analyticsJson.netWorth[0].points).toHaveLength(6);
    expect(analyticsJson.spending.categories.length).toBeGreaterThan(0);

    const appCredsRes = await handler("/api/passwords/app");
    expect(appCredsRes?.status).toBe(200);
    const appCredsJson = await appCredsRes?.json();
    expect(appCredsJson.credentials).toHaveLength(DEMO_APP_CREDENTIALS.length);

    // Autonomous Agent mission + Confirm-to-Execute in demo sandbox
    const missionRes = await handler("/api/agent/missions", {
      method: "POST",
      body: JSON.stringify({ missionId: "cashflow_guardian" }),
    });
    expect(missionRes?.status).toBe(200);
    const missionJson = await missionRes?.json();
    expect(missionJson.actions).toHaveLength(1);
    const createdActionId = missionJson.actions[0].id;

    const beforeReminders = store.reminders.length;
    const approveRes = await handler(`/api/agent/actions/${createdActionId}`, {
      method: "POST",
      body: JSON.stringify({ decision: "approve" }),
    });
    expect(approveRes?.status).toBe(200);
    expect(store.reminders.length).toBe(beforeReminders + 1);
  });

  it("encrypts and decrypts demo credentials using Envelope Encryption for PasswordCard", async () => {
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
      "encrypt",
      "decrypt",
    ]);
    const store = createInitialDemoStore();
    const encryptedStore = await encryptDemoStoreCredentials(store, key);

    const firstApp = encryptedStore.appCredentials[0];
    expect(isEnvelopeEncryption(firstApp.password!)).toBe(true);
    const decryptedPass = await decryptEnvelopeWithKey(JSON.parse(firstApp.password!), key);
    expect(decryptedPass).toBe(DEMO_APP_CREDENTIALS[0].password);

    const firstBank = encryptedStore.bankCredentials[0];
    expect(isEnvelopeEncryption(firstBank.netbankPassword!)).toBe(true);
    expect(isEnvelopeEncryption(firstBank.upiPin!)).toBe(true);
  });
});
