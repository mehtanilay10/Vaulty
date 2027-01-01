"use client";

import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import { useAppLock } from "@/components/app-lock/AppLockProvider";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { SettingsAiTab } from "@/components/settings/SettingsAiTab";
import { SettingsDangerTab } from "@/components/settings/SettingsDangerTab";
import { SettingsIntegrationsTab } from "@/components/settings/SettingsIntegrationsTab";
import { SettingsModals } from "@/components/settings/SettingsModals";
import type {
  SettingsEmailSyncState,
  SettingsSecurityEvent,
  SettingsUserStats,
  SyncConflictItem,
} from "@/components/settings/SettingsPrimitives";
import { SettingsProfileTab } from "@/components/settings/SettingsProfileTab";
import { SettingsSecurityTab } from "@/components/settings/SettingsSecurityTab";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { invalidateGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { clearWrappedVaultKey, hashPin, storeWrappedVaultKey, wrapCryptoKey } from "@/lib/key-wrap";
import { usePasswordVault } from "@/lib/password-context";
import { createRequestCache } from "@/lib/request-cache";
import { cn } from "@/lib/utils";
import type {
  AiProcessingWithDocument,
  StorageConnection,
  SyncEventWithDocument,
  User as UserType,
} from "@/types";

export function SettingsClient({
  user,
  recentEvents = [],
  syncStats = { synced: 0, failed: 0, pending: 0 },
  recentAiProcessing = [],
  hasVault = false,
  emailSync,
  notificationPreferences,
}: {
  user: UserType;
  recentEvents?: SyncEventWithDocument[];
  syncStats?: { synced: number; failed: number; pending: number };
  recentAiProcessing?: AiProcessingWithDocument[];
  hasVault?: boolean;
  emailSync?: SettingsEmailSyncState;
  notificationPreferences?: {
    reminderEmailsEnabled?: boolean;
    reminderInAppEnabled?: boolean;
    pushNotificationsEnabled?: boolean;
  };
}) {
  const { toast, confirmAction } = useFeedback();
  const router = useRouter();
  const { encryptionKey, isUnlocked: vaultUnlocked } = usePasswordVault();
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [processingAi, setProcessingAi] = useState(false);
  const [cleaningAi, setCleaningAi] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showLockVerify, setShowLockVerify] = useState(false);
  const [verifyPinValue, setVerifyPinValue] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyingLock, setVerifyingLock] = useState(false);

  // Notification Preferences State
  const [inAppAlerts, setInAppAlerts] = useState(
    notificationPreferences?.reminderInAppEnabled ?? true,
  );
  const [emailAlerts, setEmailAlerts] = useState(
    notificationPreferences?.reminderEmailsEnabled ?? true,
  );
  const [savingPreferences, setSavingPreferences] = useState(false);

  // Email sync state
  const [emailSyncState, setEmailSyncState] = useState(emailSync);
  const [syncingGmail, setSyncingGmail] = useState(false);
  const [syncingOutlook, setSyncingOutlook] = useState(false);
  const [disconnectingGmail, setDisconnectingGmail] = useState(false);
  const [disconnectingOutlook, setDisconnectingOutlook] = useState(false);

  const savePreferences = async (email: boolean, inApp: boolean) => {
    setEmailAlerts(email);
    setInAppAlerts(inApp);
    setSavingPreferences(true);
    try {
      const res = await fetch("/api/reminders", {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ preferences: { email, inApp } }),
      });
      if (!res.ok) throw new Error(t(K.settings.toasts.prefsApiFailed));
      toast(t(K.settings.toasts.prefsSaved), "success");
    } catch {
      toast(t(K.settings.toasts.prefsFailed), "error");
    } finally {
      setSavingPreferences(false);
    }
  };

  const handleSyncGmail = async () => {
    setSyncingGmail(true);
    try {
      const res = await fetch("/api/integrations/gmail/sync", {
        method: "POST",
        headers: csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.gmailSyncApiFailed));
      toast(data.message || t(K.settings.toasts.gmailSyncStarted), "success");
      setEmailSyncState((prev) =>
        prev?.gmail
          ? { ...prev, gmail: { ...prev.gmail, lastSyncedAt: new Date().toISOString() } }
          : prev,
      );
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : t(K.settings.toasts.gmailSyncFailed), "error");
    } finally {
      setSyncingGmail(false);
    }
  };

  const handleDisconnectGmail = async () => {
    setDisconnectingGmail(true);
    try {
      const res = await fetch("/api/integrations/gmail/disconnect", {
        method: "POST",
        headers: csrfHeaders(),
      });
      if (!res.ok) throw new Error(t(K.settings.toasts.gmailDisconnectFailed));
      toast(t(K.settings.toasts.gmailDisconnected), "success");
      setEmailSyncState((prev) => (prev ? { ...prev, gmail: null } : prev));
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : t(K.settings.toasts.disconnectFailed), "error");
    } finally {
      setDisconnectingGmail(false);
    }
  };

  const handleSyncOutlook = async () => {
    setSyncingOutlook(true);
    try {
      const res = await fetch("/api/integrations/outlook/sync", {
        method: "POST",
        headers: csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.outlookSyncApiFailed));
      toast(data.message || t(K.settings.toasts.outlookSyncStarted), "success");
      setEmailSyncState((prev) =>
        prev?.outlook
          ? { ...prev, outlook: { ...prev.outlook, lastSyncedAt: new Date().toISOString() } }
          : prev,
      );
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : t(K.settings.toasts.outlookSyncFailed), "error");
    } finally {
      setSyncingOutlook(false);
    }
  };

  const handleDisconnectOutlook = async () => {
    setDisconnectingOutlook(true);
    try {
      const res = await fetch("/api/integrations/outlook/disconnect", {
        method: "POST",
        headers: csrfHeaders(),
      });
      if (!res.ok) throw new Error(t(K.settings.toasts.outlookDisconnectFailed));
      toast(t(K.settings.toasts.outlookDisconnected), "success");
      setEmailSyncState((prev) => (prev ? { ...prev, outlook: null } : prev));
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : t(K.settings.toasts.disconnectFailed), "error");
    } finally {
      setDisconnectingOutlook(false);
    }
  };

  // App Lock PIN configuration modal state
  const [showPinModal, setShowPinModal] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  const [activeTab, setActiveTab] = useState<"profile" | "security" | "drive" | "ai" | "danger">(
    "profile",
  );
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useTranslation();

  const {
    enabled: appLockEnabled,
    setEnabled: setAppLockEnabled,
    hasPin: appLockHasPin,
    hasPasskey: appLockHasPasskey,
    unlockWithPin: appLockUnlockWithPin,
    unlockWithWebAuthn: appLockUnlockWithWebAuthn,
    setupPin: appLockSetupPin,
    clearPin: appLockClearPin,
    clearPasskey: appLockClearPasskey,
    clearAllAppLock: appLockClearAll,
  } = useAppLock();

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.length !== 4) {
      setPinError(t(K.settings.toasts.pinLength));
      return;
    }
    if (newPin !== confirmPin) {
      setPinError(t(K.settings.toasts.pinMismatch));
      return;
    }
    setSavingPin(true);
    setPinError(null);
    try {
      await appLockSetupPin(newPin);
      // If the vault is unlocked in memory, wrap the key and sync across devices
      if (vaultUnlocked && encryptionKey) {
        const pinHash = await hashPin(newPin);
        const wrapped = await wrapCryptoKey(pinHash, encryptionKey);
        storeWrappedVaultKey(wrapped);
        await fetch("/api/user/app-lock", {
          method: "POST",
          headers: csrfHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ wrappedKey: wrapped }),
        }).catch(() => {});
      } else {
        clearWrappedVaultKey();
      }
      setShowPinModal(false);
      setNewPin("");
      setConfirmPin("");
      toast(t(K.settings.toasts.pinSaved), "success");
    } catch (err) {
      setPinError(err instanceof Error ? err.message : t(K.settings.toasts.pinFailed));
    } finally {
      setSavingPin(false);
    }
  };

  const handleClearPin = async () => {
    const ok = await confirmAction({
      title: t(K.settings.appLock.removePinTitle),
      description: t(K.settings.appLock.removePinDesc),
      confirmLabel: t(K.settings.appLock.removePinConfirm),
      tone: "danger",
    });
    if (!ok) return;
    try {
      await appLockClearPin();
      toast(t(K.settings.toasts.pinRemoved), "success");
    } catch {
      toast(t(K.settings.toasts.pinRemoveFailed), "error");
    }
  };

  const handleClearPasskey = async () => {
    const ok = await confirmAction({
      title: t(K.settings.appLock.removePasskeyTitle),
      description: t(K.settings.appLock.removePasskeyDesc),
      confirmLabel: t(K.settings.appLock.removePasskeyConfirm),
      tone: "danger",
    });
    if (!ok) return;
    try {
      await appLockClearPasskey();
      toast(t(K.settings.toasts.passkeyRemoved), "success");
    } catch {
      toast(t(K.settings.toasts.passkeyRemoveFailed), "error");
    }
  };

  const handleClearAllAppLock = async () => {
    const ok = await confirmAction({
      title: t(K.settings.appLock.resetTitle),
      description: t(K.settings.appLock.resetDesc),
      confirmLabel: t(K.settings.appLock.resetConfirm),
      tone: "danger",
    });
    if (!ok) return;
    try {
      await appLockClearAll();
      toast(t(K.settings.toasts.appLockReset), "success");
    } catch {
      toast(t(K.settings.toasts.appLockResetFailed), "error");
    }
  };

  const handleAppLockToggle = (next: boolean) => {
    if (next) {
      // Enabling: if no method is set the provider will surface the setup flow.
      setAppLockEnabled(true);
      return;
    }
    // Disabling requires confirming with an existing method.
    if (!(appLockHasPin || appLockHasPasskey)) {
      setAppLockEnabled(false);
      return;
    }
    setVerifyError(null);
    setVerifyPinValue("");
    setShowLockVerify(true);
  };

  const confirmDisableWithPin = async () => {
    setVerifyingLock(true);
    try {
      if (verifyPinValue.length !== 4) {
        setVerifyError(t(K.settings.toasts.enterPinConfirm));
        return;
      }
      const ok = await appLockUnlockWithPin(verifyPinValue);
      if (ok) {
        setAppLockEnabled(false);
        setShowLockVerify(false);
        setVerifyPinValue("");
        return;
      }
      setVerifyError(t(K.settings.toasts.incorrectPin));
    } finally {
      setVerifyingLock(false);
    }
  };

  const confirmDisableWithPasskey = async () => {
    setVerifyingLock(true);
    try {
      const ok = await appLockUnlockWithWebAuthn();
      if (ok) {
        setAppLockEnabled(false);
        setShowLockVerify(false);
        return;
      }
      setVerifyError(t(K.settings.toasts.passkeyVerifyFailed));
    } finally {
      setVerifyingLock(false);
    }
  };
  const [connection, setConnection] = useState<StorageConnection | null>(null);
  const [stats, setStats] = useState<SettingsUserStats | null>(null);
  const [showSyncActivity, setShowSyncActivity] = useState(false);
  const [showAiActivity, setShowAiActivity] = useState(false);
  const [securityEvents, setSecurityEvents] = useState<SettingsSecurityEvent[]>([]);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [showDeleteDriveDocsModal, setShowDeleteDriveDocsModal] = useState(false);
  const [showCleaningAiModal, setShowCleaningAiModal] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deletingDriveDocs, setDeletingDriveDocs] = useState(false);
  const [isDownloadingTakeout, setIsDownloadingTakeout] = useState(false);
  const [syncConflicts, setSyncConflicts] = useState<SyncConflictItem[]>([]);
  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(null);

  const fetchSyncConflicts = async () => {
    try {
      const res = await fetch("/api/documents/conflicts");
      if (res.ok) {
        const data = await res.json();
        setSyncConflicts(data.conflicts ?? []);
      }
    } catch (err) {
      console.error("Failed to fetch sync conflicts:", err);
    }
  };

  const handleResolveConflict = async (documentId: string, resolution: "drive" | "vaulty") => {
    setResolvingConflictId(documentId);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/resolve-conflict`, {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ resolution }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.conflictFailed));
      setSyncConflicts((prev) => prev.filter((c) => c.id !== documentId));
      toast(
        resolution === "drive"
          ? t(K.settings.toasts.conflictDrive)
          : t(K.settings.toasts.conflictVaulty),
        "success",
      );
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.settings.toasts.conflictFailed);
      setErrorMessage(message);
    } finally {
      setResolvingConflictId(null);
    }
  };

  const fetchConnectionStatus = async () => {
    try {
      const res = await fetch("/api/integrations/google-drive/status");
      if (res.ok) {
        const data = await res.json();
        setConnection(data.connection);
      }
    } catch (err) {
      console.error("Failed to fetch connection status:", err);
    }
  };

  const fetchStats = async () => {
    try {
      const cachedFetch = createRequestCache(async () => {
        const res = await fetch("/api/user/stats");
        if (!res.ok) throw new Error("Failed to fetch stats");
        return res.json();
      }, "user-stats");
      const data = await cachedFetch();
      setStats(data as Parameters<typeof setStats>[0]);
    } catch (err) {
      console.error("Failed to fetch stats:", err);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void fetchConnectionStatus();
      void fetchStats();
      void fetchSyncConflicts();
      void fetch("/api/user/audit-logs?limit=10")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.events) setSecurityEvents(data.events);
        })
        .catch(() => {});
    });
  }, []);

  const handleRevokeSessions = async () => {
    if (
      !(await confirmAction({
        title: t(K.settings.toasts.revokeTitle),
        description: t(K.settings.toasts.revokeDesc),
        confirmLabel: t(K.settings.toasts.revokeConfirm),
        tone: "danger",
      }))
    )
      return;
    setRevokingSessions(true);
    try {
      const response = await fetch("/api/user/sessions/revoke", {
        method: "POST",
        headers: csrfHeaders(),
      });
      if (!response.ok) throw new Error(t(K.settings.toasts.revokeFailed));
      await signOut({ callbackUrl: "/auth/signin?reason=sessions-revoked" });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t(K.settings.toasts.revokeFailed));
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleConnect = async () => {
    setConnecting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/integrations/google-drive/connect");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.connectFailed));
      if (data.authUrl) {
        window.location.assign(data.authUrl);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.settings.toasts.connectDriveFailed);
      setErrorMessage(message);
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/integrations/google-drive/disconnect", {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      if (!res.ok) throw new Error(t(K.settings.toasts.disconnectFailed));
      setConnection(null);
      invalidateGoogleDriveStatus();
      setStatusMessage(t(K.settings.toasts.driveDisconnected));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t(K.settings.toasts.disconnectDriveFailed);
      setErrorMessage(message);
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/integrations/google-drive/sync", {
        method: "POST",
        headers: csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.syncFailed));
      setStatusMessage(
        t(K.settings.toasts.syncDone, {
          docs: data.result.documentsProcessed,
          folders: data.result.foldersProcessed,
        }),
      );
      fetchConnectionStatus();
      fetchStats();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.settings.toasts.syncFailed);
      setErrorMessage(message);
    } finally {
      setSyncing(false);
    }
  };

  const handleBatchAi = async (targetStatus: "FAILED" | "PENDING" | "ALL") => {
    setProcessingAi(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/documents/ai/batch", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ status: targetStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.batchFailed));
      setStatusMessage(
        t(K.settings.toasts.batchQueued, {
          queued: data.queued,
          alreadyQueued: data.alreadyQueued,
          alreadyProcessing: data.alreadyProcessing,
          skipped: data.skipped,
        }),
      );
      fetchStats();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.settings.toasts.batchFailed);
      setErrorMessage(message);
    } finally {
      setProcessingAi(false);
    }
  };

  const handleCleanupAi = async () => {
    setCleaningAi(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/cleanup-ai", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.cleanupFailed));
      setStatusMessage(data.message || t(K.settings.toasts.cleanupDone));
      fetchStats();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.settings.toasts.cleanupFailed);
      setErrorMessage(message);
    } finally {
      setCleaningAi(false);
    }
  };

  const handleQueueAllAi = async () => {
    setProcessingAi(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/documents/ai/batch", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ status: "ALL" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.batchFailed));
      setStatusMessage(
        t(K.settings.toasts.batchQueued, {
          queued: data.queued,
          alreadyQueued: data.alreadyQueued,
          alreadyProcessing: data.alreadyProcessing,
          skipped: data.skipped,
        }),
      );
      fetchStats();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.settings.toasts.batchFailed);
      setErrorMessage(message);
    } finally {
      setProcessingAi(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/user/account", { method: "DELETE", headers: csrfHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.deleteAccountFailed));
      await signOut({ callbackUrl: "/" });
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.settings.toasts.deleteAccountFailed);
      setErrorMessage(message);
      setDeletingAccount(false);
    }
  };

  const handleDeleteDriveDocs = async () => {
    setDeletingDriveDocs(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/user/drive-docs", {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.settings.toasts.deleteDriveFailed));
      setStatusMessage(
        t(K.settings.toasts.driveDocsDeleted, {
          files: data.counts?.files ?? 0,
          folders: data.counts?.folders ?? 0,
        }),
      );
      setShowDeleteDriveDocsModal(false);
      fetchConnectionStatus();
      fetchStats();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.settings.toasts.deleteDriveFailed);
      setErrorMessage(message);
    } finally {
      setDeletingDriveDocs(false);
    }
  };

  const handleDownloadTakeout = async () => {
    setIsDownloadingTakeout(true);
    setStatusMessage("");
    setErrorMessage("");

    try {
      const res = await fetch("/api/user/takeout");
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || t(K.settings.profile.takeoutApiFailed));
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vaulty-takeout-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      setStatusMessage(t(K.settings.profile.takeoutDone));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t(K.settings.profile.takeoutFailed));
    } finally {
      setIsDownloadingTakeout(false);
    }
  };

  const isConnected = connection && connection.status === "CONNECTED";

  const tabs = [
    {
      id: "profile",
      labelKey: K.settings.tabs.profile,
      icon: User,
      sections: [
        { id: "identity", labelKey: K.settings.sections.identity },
        { id: "theme", labelKey: K.settings.sections.appearance },
        { id: "language", labelKey: K.settings.sections.language },
        { id: "notifications", labelKey: K.settings.sections.notifications },
        { id: "takeout", labelKey: K.settings.sections.takeout },
      ],
    },
    {
      id: "security",
      labelKey: K.settings.tabs.security,
      icon: ShieldCheck,
      sections: [
        { id: "app-lock", labelKey: K.settings.sections.appLock },
        { id: "master-password", labelKey: K.settings.sections.masterPassword },
        { id: "pdf-passwords", labelKey: K.settings.sections.pdfPasswords },
        { id: "sessions", labelKey: K.settings.sections.sessions },
        { id: "security-activity", labelKey: K.settings.sections.securityLog },
      ],
    },
    {
      id: "drive",
      labelKey: K.settings.tabs.drive,
      icon: Cloud,
      sections: [
        { id: "storage", labelKey: K.settings.sections.storage },
        { id: "sync-status", labelKey: K.settings.sections.syncHistory },
        { id: "gmail-sync", labelKey: K.settings.sections.gmailSync },
        { id: "outlook-sync", labelKey: K.settings.sections.outlookSync },
      ],
    },
    {
      id: "ai",
      labelKey: K.settings.tabs.ai,
      icon: Sparkles,
      sections: [
        { id: "ai-summary", labelKey: K.settings.sections.aiSummary },
        ...(stats?.worker
          ? [{ id: "queue-health", labelKey: K.settings.sections.queueHealth } as const]
          : []),
      ],
    },
    {
      id: "danger",
      labelKey: K.settings.tabs.danger,
      icon: AlertOctagon,
      sections: [{ id: "danger-zone", labelKey: K.settings.sections.dangerZone }],
    },
  ] as const;

  const activeTabConfig = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t(K.settings.title)} icon={<User className="h-5 w-5" />} />

      {/* Sticky tab bar + section index — mobile/tablet; desktop uses sticky index sidebar */}
      <div className="sticky top-14 z-20 -mx-4 bg-background/95 px-4 pt-1 backdrop-blur sm:-mx-6 sm:px-6 xl:hidden">
        <div className="border-b border-border-subtle">
          <Tabs
            value={activeTab}
            onValueChange={(val) =>
              setActiveTab(val as "profile" | "security" | "drive" | "ai" | "danger")
            }
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <Tab
                  key={tab.id}
                  value={tab.id}
                  active={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  icon={<Icon className="h-4 w-4" />}
                >
                  {t(tab.labelKey)}
                </Tab>
              );
            })}
          </Tabs>
        </div>

        {activeTabConfig.sections.length > 1 && (
          <nav
            aria-label={t(K.settings.sectionIndex)}
            className="flex items-center gap-1.5 overflow-x-auto py-2.5 no-scrollbar"
          >
            {activeTabConfig.sections.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => scrollToSection(section.id)}
                className="shrink-0 rounded-full border border-border-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
              >
                {t(section.labelKey)}
              </button>
            ))}
          </nav>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="hidden xl:block">
          <nav
            aria-label={t(K.settings.settingsSections)}
            className="sticky top-20 space-y-1 rounded-xl border border-border-subtle bg-surface p-2.5 shadow-xs"
          >
            <p className="px-2.5 pb-1.5 pt-1 font-mono text-[11px] font-medium text-text-muted">
              {t(K.settings.sidebarTitle)}
            </p>
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <div key={tab.id} className="space-y-0.5">
                  <button
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors",
                      isActive
                        ? "bg-brand-subtle text-brand font-semibold"
                        : "text-text-secondary hover:bg-surface-muted hover:text-text-primary",
                    )}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-brand" />
                    )}
                    <Icon className={cn("h-4 w-4", isActive ? "text-brand" : "text-text-muted")} />
                    <span>{t(tab.labelKey)}</span>
                  </button>
                  {isActive && tab.sections.length > 1 && (
                    <div className="ml-4 space-y-0.5 border-l border-border-subtle pl-2.5 py-1">
                      {tab.sections.map((section) => (
                        <button
                          key={section.id}
                          type="button"
                          onClick={() => scrollToSection(section.id)}
                          className="flex w-full items-center rounded-md px-2 py-1 text-left text-[12px] text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
                        >
                          {t(section.labelKey)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        <div
          role="tabpanel"
          aria-label={t(activeTabConfig.labelKey)}
          className="min-w-0 max-w-4xl space-y-5"
        >
          {statusMessage && (
            <Alert variant="success">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{statusMessage}</span>
            </Alert>
          )}

          {errorMessage && (
            <Alert variant="danger">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{errorMessage}</span>
            </Alert>
          )}

          {/* 1. Profile Tab */}
          {activeTab === "profile" && (
            <SettingsProfileTab
              user={user}
              theme={theme}
              resolvedTheme={resolvedTheme}
              setTheme={setTheme}
              inAppAlerts={inAppAlerts}
              emailAlerts={emailAlerts}
              savingPreferences={savingPreferences}
              savePreferences={savePreferences}
              isDownloadingTakeout={isDownloadingTakeout}
              onDownloadTakeout={handleDownloadTakeout}
            />
          )}

          {/* Security: app lock, master password, sessions and audit activity. */}
          {activeTab === "security" && (
            <SettingsSecurityTab
              appLockEnabled={appLockEnabled}
              appLockHasPin={appLockHasPin}
              appLockHasPasskey={appLockHasPasskey}
              hasVault={hasVault}
              revokingSessions={revokingSessions}
              securityEvents={securityEvents}
              onAppLockToggle={handleAppLockToggle}
              onOpenPinModal={() => {
                setPinError(null);
                setNewPin("");
                setConfirmPin("");
                setShowPinModal(true);
              }}
              onClearPin={handleClearPin}
              onClearPasskey={handleClearPasskey}
              onClearAllAppLock={handleClearAllAppLock}
              onRevokeSessions={handleRevokeSessions}
            />
          )}

          {/* 2. Google Drive Tab */}
          {activeTab === "drive" && (
            <SettingsIntegrationsTab
              isConnected={Boolean(isConnected)}
              connection={connection}
              connecting={connecting}
              disconnecting={disconnecting}
              syncing={syncing}
              syncStats={syncStats}
              recentEventsCount={recentEvents.length}
              syncConflicts={syncConflicts}
              resolvingConflictId={resolvingConflictId}
              emailSync={emailSyncState}
              syncingGmail={syncingGmail}
              disconnectingGmail={disconnectingGmail}
              syncingOutlook={syncingOutlook}
              disconnectingOutlook={disconnectingOutlook}
              onConnect={handleConnect}
              onDisconnect={handleDisconnect}
              onSync={handleSync}
              onShowSyncActivity={() => setShowSyncActivity(true)}
              onResolveConflict={handleResolveConflict}
              onSyncGmail={handleSyncGmail}
              onDisconnectGmail={handleDisconnectGmail}
              onSyncOutlook={handleSyncOutlook}
              onDisconnectOutlook={handleDisconnectOutlook}
            />
          )}

          {/* 3. AI Summary Tab */}
          {activeTab === "ai" && (
            <SettingsAiTab
              stats={stats}
              processingAi={processingAi}
              cleaningAi={cleaningAi}
              recentAiCount={recentAiProcessing.length}
              onBatchAi={handleBatchAi}
              onQueueAllAi={handleQueueAllAi}
              onShowAiActivity={() => setShowAiActivity(true)}
            />
          )}

          {/* 4. Danger zone Tab */}
          {activeTab === "danger" && (
            <SettingsDangerTab
              deletingDriveDocs={deletingDriveDocs}
              cleaningAi={cleaningAi}
              deletingAccount={deletingAccount}
              onOpenDeleteDriveDocs={() => setShowDeleteDriveDocsModal(true)}
              onOpenCleaningAi={() => setShowCleaningAiModal(true)}
              onOpenDeleteAccount={() => setShowDeleteAccountModal(true)}
            />
          )}
        </div>
      </div>

      <SettingsModals
        showSyncActivity={showSyncActivity}
        onCloseSyncActivity={() => setShowSyncActivity(false)}
        recentEvents={recentEvents}
        showAiActivity={showAiActivity}
        onCloseAiActivity={() => setShowAiActivity(false)}
        recentAiProcessing={recentAiProcessing}
        showDeleteAccountModal={showDeleteAccountModal}
        onCloseDeleteAccountModal={() => setShowDeleteAccountModal(false)}
        deletingAccount={deletingAccount}
        onDeleteAccount={handleDeleteAccount}
        showDeleteDriveDocsModal={showDeleteDriveDocsModal}
        onCloseDeleteDriveDocsModal={() => setShowDeleteDriveDocsModal(false)}
        deletingDriveDocs={deletingDriveDocs}
        onDeleteDriveDocs={handleDeleteDriveDocs}
        showCleaningAiModal={showCleaningAiModal}
        onCloseCleaningAiModal={() => setShowCleaningAiModal(false)}
        cleaningAi={cleaningAi}
        onCleanupAi={handleCleanupAi}
        showLockVerify={showLockVerify}
        onCloseLockVerify={() => setShowLockVerify(false)}
        verifyError={verifyError}
        appLockHasPin={appLockHasPin}
        appLockHasPasskey={appLockHasPasskey}
        verifyPinValue={verifyPinValue}
        onVerifyPinChange={setVerifyPinValue}
        verifyingLock={verifyingLock}
        onConfirmDisableWithPin={confirmDisableWithPin}
        onConfirmDisableWithPasskey={confirmDisableWithPasskey}
        showPinModal={showPinModal}
        onClosePinModal={() => setShowPinModal(false)}
        pinError={pinError}
        newPin={newPin}
        onNewPinChange={setNewPin}
        confirmPin={confirmPin}
        onConfirmPinChange={setConfirmPin}
        savingPin={savingPin}
        onSavePin={handleSavePin}
      />
    </div>
  );
}
