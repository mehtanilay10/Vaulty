"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Lock, RotateCcw, Settings, Mail, ArrowLeft } from "lucide-react";
import { AppLockProvider } from "@/components/app-lock/AppLockProvider";
import { DemoProvider } from "@/components/demo/DemoContext";
import { DashboardOverviewClient } from "@/components/dashboard/DashboardOverviewClient";
import { DocumentDetailClient } from "@/components/my-vault/documents/DocumentDetailClient";
import { DocumentsClient } from "@/components/my-vault/documents/DocumentsClient";
import { DocumentsOverviewClient } from "@/components/my-vault/documents/DocumentsOverviewClient";
import { FolderDetailClient } from "@/components/my-vault/folders/FolderDetailClient";
import { FoldersClient } from "@/components/my-vault/folders/FoldersClient";
import { FamilyClient } from "@/components/planning-sharing/family/FamilyClient";
import { NotesClient } from "@/components/my-vault/notes/NotesClient";
import { PasswordsClient } from "@/components/my-vault/credentials/PasswordsClient";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { ReminderCalendarClient } from "@/components/planning-sharing/reminders/ReminderCalendarClient";
import { RemindersClient } from "@/components/planning-sharing/reminders/RemindersClient";
import { ChatClient } from "@/components/ai-assistant/chat/ChatClient";
import { VaultyAgentClient } from "@/components/ai-assistant/agent/VaultyAgentClient";
import { McpAccessClient } from "@/components/ai-assistant/agent/McpAccessClient";
import { AppShell } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { WealthClient } from "@/app/(app)/my-vault/wealth/WealthClient";
import { AccountsClient } from "@/app/(app)/my-vault/wealth/accounts/AccountsClient";
import { AssetsClient } from "@/app/(app)/my-vault/wealth/assets/AssetsClient";
import { AccountDetailClient } from "@/app/(app)/my-vault/wealth/accounts/[accountId]/AccountDetailClient";
import { EmailSyncClient } from "@/app/(app)/connections/email-sync/EmailSyncClient";
import { isPhysicalAssetType } from "@/lib/wealth";
import { UploadProvider } from "@/app/contexts/UploadContext";
import { invalidateGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import {
  buildCalendarEvents,
  buildDashboardProps,
  buildDocumentsOverviewProps,
  buildFoldersWithCounts,
  buildWealthSummaryAndBreakdown,
  createInitialDemoStore,
  encryptDemoStoreCredentials,
  type DemoStore,
} from "@/lib/demo-data";
import { createDemoFetchHandler } from "@/lib/demo-fetch";
import { PasswordVaultProvider, usePasswordVault } from "@/lib/password-context";

function DemoSandboxShell({
  store,
  setStore,
  activePath,
  navigate,
  resetDemo,
  onKeyReady,
  resetEpoch,
  children,
}: {
  store: DemoStore;
  setStore: (updater: (prev: DemoStore) => DemoStore) => void;
  activePath: string;
  navigate: (href: string) => void;
  resetDemo: () => void;
  onKeyReady: (key: CryptoKey) => void;
  resetEpoch: number;
  children: React.ReactNode;
}) {
  const { unlockVault } = usePasswordVault();
  const { toast } = useFeedback();
  const [sandboxReady, setSandboxReady] = useState(false);
  const storeRef = useRef(store);

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  useEffect(() => {
    let active = true;
    const originalFetch = window.fetch.bind(window);
    const handleDemoFetch = createDemoFetchHandler(
      () => storeRef.current,
      (updater) => {
        const next = updater(storeRef.current);
        storeRef.current = next;
        setStore(() => next);
      },
    );

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const intercepted = await handleDemoFetch(input, init);
      if (intercepted) return intercepted;
      return originalFetch(input, init);
    };

    invalidateGoogleDriveStatus();

    async function bootstrapDemoKey() {
      try {
        const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
          "encrypt",
          "decrypt",
        ]);
        const encryptedStore = await encryptDemoStoreCredentials(storeRef.current, key);
        if (active) {
          storeRef.current = encryptedStore;
          setStore(() => encryptedStore);
          onKeyReady(key);
          unlockVault(key, "demo-salt", "DemoMasterPass123!");
        }
      } catch {
        // Fallback when WebCrypto unavailable in constrained test runners
      } finally {
        if (active) {
          setSandboxReady(true);
        }
      }
    }

    void bootstrapDemoKey();

    return () => {
      active = false;
      window.fetch = originalFetch;
      invalidateGoogleDriveStatus();
    };
  }, [onKeyReady, setStore, unlockVault]);

  const handleLinkCapture = useCallback(
    async (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref === "#") return;

      // Handle demo PDF downloads inline without leaving `/demo`
      if (rawHref.startsWith("/api/documents/") && rawHref.endsWith("/file")) {
        e.preventDefault();
        e.stopPropagation();
        try {
          const res = await fetch(rawHref);
          if (!res.ok) throw new Error("Download failed");
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = blobUrl;
          link.download = "Vaulty_Sample_Document.pdf";
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(blobUrl);
        } catch {
          toast("Could not prepare sample PDF download.", "error");
        }
        return;
      }

      // Allow leaving sandbox for landing, sign-in, or external URLs
      if (
        rawHref === "/" ||
        rawHref.startsWith("/auth/") ||
        rawHref.startsWith("http://") ||
        rawHref.startsWith("https://") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      if (rawHref.startsWith("/")) {
        e.preventDefault();
        e.stopPropagation();
        navigate(rawHref);
      }
    },
    [navigate, toast],
  );

  const demoBanner = (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/25 bg-brand/5 px-4 py-2.5 text-xs">
      <div className="flex items-center gap-2.5 text-text-secondary">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-brand/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-brand">
          Interactive Sandbox
        </span>
        <span>
          Exploring Vaulty&apos;s live workspace with browser-only household sample data. Edits
          reset on leave.
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={resetDemo}>
          <RotateCcw className="h-3.5 w-3.5" />
          Reset sample data
        </Button>
        <Link href="/auth/signin">
          <Button variant="primary" size="sm">
            Create free vault
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
    </div>
  );

  if (!sandboxReady) {
    return (
      <div className="min-h-screen bg-background text-text-primary flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-text-muted">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>Loading interactive vault sandbox…</span>
        </div>
      </div>
    );
  }

  return (
    <div onClickCapture={handleLinkCapture} data-demo-active-path={activePath}>
      <AppShell topBanner={demoBanner}>
        <div key={resetEpoch}>{children}</div>
      </AppShell>
    </div>
  );
}

export function DemoWorkspace() {
  const [store, setStore] = useState<DemoStore>(() => createInitialDemoStore());
  const [activePath, setActivePath] = useState<string>("/dashboard");
  const [resetEpoch, setResetEpoch] = useState(0);
  const demoKeyRef = useRef<CryptoKey | null>(null);
  const { toast } = useFeedback();

  const handleKeyReady = useCallback((key: CryptoKey) => {
    demoKeyRef.current = key;
  }, []);

  const navigate = useCallback((href: string) => {
    setActivePath(href.startsWith("/") ? href : `/${href}`);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, []);

  const resetDemo = useCallback(() => {
    const fresh = createInitialDemoStore();
    const key = demoKeyRef.current;
    if (!key) {
      setStore(fresh);
      setResetEpoch((n) => n + 1);
      toast("Sandbox reset to default sample household.", "info");
      return;
    }
    void encryptDemoStoreCredentials(fresh, key).then((encrypted) => {
      setStore(encrypted);
      setResetEpoch((n) => n + 1);
      toast("Sandbox reset to default sample household.", "info");
    });
  }, [toast]);

  const demoUser = useMemo(
    () => ({
      id: store.user.id,
      name: store.user.name || "Aarav Mehta",
      email: store.user.email || "aarav.mehta@example.com",
      image: store.user.image ?? null,
    }),
    [store.user.email, store.user.id, store.user.image, store.user.name],
  );

  const [pathnamePart, searchPart = ""] = activePath.split("?");
  const foldersWithCounts = useMemo(() => buildFoldersWithCounts(store), [store]);
  const folderOptions = useMemo(
    () => store.folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId })),
    [store.folders],
  );
  const wealthData = useMemo(() => buildWealthSummaryAndBreakdown(store), [store]);

  const renderActiveRoute = () => {
    if (pathnamePart === "/" || pathnamePart === "" || pathnamePart === "/dashboard") {
      return <DashboardOverviewClient {...buildDashboardProps(store)} />;
    }

    if (pathnamePart === "/my-vault/documents") {
      return <DocumentsOverviewClient {...buildDocumentsOverviewProps(store)} />;
    }

    if (pathnamePart === "/my-vault/documents/library") {
      const folderFilter = new URLSearchParams(searchPart).get("folderId");
      const filteredDocs = folderFilter
        ? store.documents.filter((d) => d.folderId === folderFilter)
        : store.documents;
      return (
        <DocumentsClient
          key={folderFilter || "all-docs"}
          initialDocuments={filteredDocs}
          folders={folderOptions}
          currentUserId={store.user.id}
          initialHasMore={false}
          initialTotal={filteredDocs.length}
        />
      );
    }

    if (pathnamePart.startsWith("/my-vault/documents/")) {
      const docId = pathnamePart.replace("/my-vault/documents/", "").split("/")[0];
      const doc = store.documents.find((d) => d.id === docId);
      if (!doc) {
        return <DocumentsOverviewClient {...buildDocumentsOverviewProps(store)} />;
      }
      return (
        <DocumentDetailClient key={doc.id} document={doc} folders={folderOptions} isOwner={true} />
      );
    }

    if (pathnamePart === "/my-vault/folders") {
      return <FoldersClient initialFolders={foldersWithCounts} />;
    }

    if (pathnamePart.startsWith("/my-vault/folders/")) {
      const folderId = pathnamePart.replace("/my-vault/folders/", "").split("/")[0];
      const folder = foldersWithCounts.find((f) => f.id === folderId);
      if (!folder) {
        return <FoldersClient initialFolders={foldersWithCounts} />;
      }
      return (
        <FolderDetailClient
          key={folder.id}
          folder={folder}
          breadcrumbs={[{ id: folder.id, name: folder.name }]}
          isOwner={true}
        />
      );
    }

    if (pathnamePart === "/my-vault/wealth") {
      return (
        <WealthClient
          summary={wealthData.summary}
          breakdown={wealthData.breakdown}
          accounts={wealthData.accounts}
        />
      );
    }

    if (pathnamePart === "/my-vault/wealth/accounts") {
      return <AccountsClient accounts={wealthData.accounts} />;
    }

    if (pathnamePart === "/my-vault/wealth/assets") {
      return (
        <AssetsClient
          assets={wealthData.accounts.filter((account) => isPhysicalAssetType(account.type))}
        />
      );
    }

    if (pathnamePart.startsWith("/my-vault/wealth/accounts/")) {
      const accountId = pathnamePart.replace("/my-vault/wealth/accounts/", "").split("/")[0];
      const account = wealthData.accounts.find((a) => a.id === accountId);
      if (!account) {
        return <AccountsClient accounts={wealthData.accounts} />;
      }
      const accountTxs = store.transactions.filter((t) => t.accountId === account.id);
      return (
        <AccountDetailClient
          key={account.id}
          account={{ ...account, transactions: accountTxs }}
          linkedBrokers={[]}
        />
      );
    }

    if (pathnamePart === "/my-vault/credentials") {
      return (
        <PasswordsClient
          hasVault={true}
          hasRecoverySetup={true}
          initialAppCredentials={store.appCredentials}
          initialBankCredentials={store.bankCredentials}
          mode="dashboard"
        />
      );
    }

    if (pathnamePart === "/my-vault/credentials/authenticator") {
      return (
        <PasswordsClient
          hasVault={true}
          hasRecoverySetup={true}
          initialAppCredentials={store.appCredentials}
          initialBankCredentials={store.bankCredentials}
          mode="authenticator"
        />
      );
    }

    if (
      pathnamePart === "/my-vault/credentials/passwords" ||
      pathnamePart === "/my-vault/credentials/account"
    ) {
      return (
        <PasswordsClient
          hasVault={true}
          hasRecoverySetup={true}
          initialAppCredentials={store.appCredentials}
          initialBankCredentials={store.bankCredentials}
          mode="account"
        />
      );
    }

    if (pathnamePart === "/my-vault/credentials/bank") {
      return (
        <PasswordsClient
          hasVault={true}
          hasRecoverySetup={true}
          initialAppCredentials={store.appCredentials}
          initialBankCredentials={store.bankCredentials}
          mode="bank"
        />
      );
    }

    if (pathnamePart === "/planning-sharing/reminders") {
      return <RemindersClient initialReminders={store.reminders} hasFamilyReminders={false} />;
    }

    if (pathnamePart === "/planning-sharing/reminders/calendar-view") {
      return <ReminderCalendarClient events={buildCalendarEvents(store)} />;
    }

    if (pathnamePart === "/my-vault/notes") {
      return <NotesClient initialNotes={store.notes} hasFamilyNotes={false} />;
    }

    if (pathnamePart === "/ai-assistant/agent") {
      return <VaultyAgentClient />;
    }

    if (pathnamePart === "/connections/mcp") {
      return <McpAccessClient />;
    }

    if (pathnamePart === "/ai-assistant/chat") {
      return <ChatClient sessions={store.chatSessions} />;
    }

    if (pathnamePart === "/planning-sharing/family") {
      return <FamilyClient overview={store.family} />;
    }

    if (
      pathnamePart === "/connections/email-sync" ||
      pathnamePart === "/my-vault/wealth/email-sync"
    ) {
      const syncAccounts = store.accounts
        .filter((a) => a.status === "ACTIVE" && !isPhysicalAssetType(a.type))
        .map((a) => ({
          id: a.id,
          name: a.name,
          bankName: a.bankName ?? a.provider ?? null,
          type: a.type,
          currency: a.currency,
        }));
      return (
        <div className="space-y-6">
          <PageHeader title="Email Sync" icon={<Mail className="h-5 w-5" />} />
          <EmailSyncClient
            readOnlyDemo
            initialInboundConfig={{
              forwardingAddress: `${store.user.inboundEmailSlug || "aarav-demo"}+${store.user.inboundEmailToken || "demo"}@inbound.example.com`,
              enabled: true,
            }}
            initialGmailConnection={{
              emailAddress: store.user.email || "aarav.mehta@example.com",
              status: "CONNECTED",
              lastSyncedAt: new Date(store.user.updatedAt).toISOString(),
              connectedAt: new Date(store.user.createdAt).toISOString(),
              syncLookbackDays: 7,
            }}
            initialGmailHasMore={false}
            initialGmailLookbackDays={7}
            initialOutlookConnection={null}
            initialOutlookHasMore={false}
            initialOutlookLookbackDays={7}
            accounts={syncAccounts}
            folders={folderOptions}
            initialCounts={{ transactions: 2, documents: 2, reminders: 2 }}
          />
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <PageHeader
          title="Account Settings"
          subtitle="Connected OAuth accounts and security recovery are enabled in your private vault."
          icon={<Settings className="h-5 w-5" />}
        />
        <Card className="p-8">
          <EmptyState
            icon={<Lock className="h-6 w-6" />}
            title="Security & Recovery Settings"
            description="Sign in with your own Google Drive account to connect Gmail or Outlook sync, configure App Lock PINs, generate offline recovery keys, or export encrypted backups."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button variant="secondary" onClick={() => navigate("/dashboard")}>
                  <ArrowLeft className="h-4 w-4" />
                  Back to Overview
                </Button>
                <Link href="/auth/signin">
                  <Button variant="primary">
                    Create free vault
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            }
          />
        </Card>
      </div>
    );
  };

  return (
    <DemoProvider
      value={{
        isDemo: true,
        activePath: pathnamePart,
        navigate,
        demoUser,
        resetDemo,
      }}
    >
      <AppLockProvider>
        <PasswordVaultProvider>
          <UploadProvider>
            <DemoSandboxShell
              store={store}
              setStore={setStore}
              activePath={pathnamePart}
              navigate={navigate}
              resetDemo={resetDemo}
              onKeyReady={handleKeyReady}
              resetEpoch={resetEpoch}
            >
              {renderActiveRoute()}
            </DemoSandboxShell>
          </UploadProvider>
        </PasswordVaultProvider>
      </AppLockProvider>
    </DemoProvider>
  );
}
