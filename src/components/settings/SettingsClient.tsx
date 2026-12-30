"use client";

import {
  Activity,
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Folder,
  HardDrive,
  Import,
  KeyRound,
  Languages,
  Mail,
  Monitor,
  Moon,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Unplug,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import { useAppLock } from "@/components/app-lock/AppLockProvider";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { MasterPasswordManager } from "@/components/settings/MasterPasswordManager";
import { PdfPasswordSettings } from "@/components/settings/PdfPasswordSettings";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Switch } from "@/components/ui/Switch";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { invalidateGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import { K, localeKeys, locales, useTranslation } from "@/i18n";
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

interface SyncConflictItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: string;
  storageFileId: string | null;
  storageModifiedAt: string | null;
  storageWebViewLink: string | null;
  folder: { id: string; name: string } | null;
  conflictDetectedAt: string | null;
  conflictMeta: { vaultyModified?: string; driveModified?: string };
}

const metricTones = {
  brand: "border-brand/15 bg-brand-subtle text-brand",
  success: "border-success/20 bg-success-subtle text-success",
  warning: "border-warning/25 bg-warning-subtle text-warning",
  danger: "border-danger/20 bg-danger-subtle text-danger",
  info: "border-info/20 bg-info-subtle text-info",
  neutral: "border-border-subtle bg-surface-muted text-text-muted",
} as const;

function MetricTile({
  label,
  value,
  icon,
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  tone?: keyof typeof metricTones;
}) {
  return (
    <div className="rounded-lg border border-border-subtle bg-surface-muted/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-text-muted">{label}</p>
        {icon && (
          <span
            className={`flex h-6 w-6 items-center justify-center rounded border ${metricTones[tone]}`}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-xl font-semibold leading-6 text-text-primary">{value}</p>
    </div>
  );
}

function SettingsSection({
  id,
  icon,
  title,
  description,
  badge,
  children,
  className = "",
  tone = "brand",
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  description?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  tone?: "brand" | "danger";
}) {
  return (
    <section id={id} className={`card scroll-mt-20 p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
              tone === "danger"
                ? "border-danger/20 bg-danger-subtle text-danger"
                : "border-brand/15 bg-brand-subtle text-brand"
            }`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-text-primary">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-text-muted">{description}</p>}
          </div>
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>
      {children}
    </section>
  );
}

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
  emailSync?: {
    gmail?: {
      emailAddress: string;
      status: string;
      lastSyncedAt: string | null;
      connectedAt: string;
    } | null;
    outlook?: {
      emailAddress: string;
      status: string;
      lastSyncedAt: string | null;
      connectedAt: string;
    } | null;
  };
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
      router.refresh();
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
      router.refresh();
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
      router.refresh();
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
      router.refresh();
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
  const { locale, setLocale, t, formatDate, formatDateTime } = useTranslation();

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
  const [stats, setStats] = useState<{
    totalFolders: number;
    totalDocuments: number;
    aiProcessed: number;
    aiQueued: number;
    aiProcessing: number;
    aiFailed: number;
    aiUnprocessed: number;
    worker?: {
      queued: number;
      processing: number;
      failed: number;
      retrying: number;
      oldestQueuedAt: string | null;
      avgProcessingTimeSeconds: number;
      successRate: number;
    };
  } | null>(null);
  const [showSyncActivity, setShowSyncActivity] = useState(false);
  const [showAiActivity, setShowAiActivity] = useState(false);
  const [securityEvents, setSecurityEvents] = useState<
    { id: string; action: string; createdAt: string; source: string }[]
  >([]);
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
      router.refresh();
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
      router.refresh();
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
      router.refresh();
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
      router.refresh();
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

  const getOperationIcon = (operation: string) => {
    switch (operation) {
      case "UPLOAD":
        return <FileText className="w-4 h-4" />;
      case "DOWNLOAD":
        return <Download className="w-4 h-4" />;
      case "UPDATE":
        return <Edit3 className="w-4 h-4" />;
      case "RENAME":
        return <Edit3 className="w-4 h-4" />;
      case "MOVE":
        return <Folder className="w-4 h-4" />;
      case "DELETE":
        return <Trash2 className="w-4 h-4" />;
      case "IMPORT":
        return <Import className="w-4 h-4" />;
      case "CONFLICT":
        return <AlertTriangle className="w-4 h-4" />;
      default:
        return <FileText className="w-4 h-4" />;
    }
  };

  const getOperationLabel = (operation: string) => {
    const labels: Record<string, string> = {
      UPLOAD: t(K.settings.ops.UPLOAD),
      DOWNLOAD: t(K.settings.ops.DOWNLOAD),
      UPDATE: t(K.settings.ops.UPDATE),
      RENAME: t(K.settings.ops.RENAME),
      MOVE: t(K.settings.ops.MOVE),
      DELETE: t(K.settings.ops.DELETE),
      IMPORT: t(K.settings.ops.IMPORT),
      CONFLICT: t(K.settings.ops.CONFLICT),
    };
    return labels[operation] || operation;
  };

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
            <>
              <SettingsSection
                id="identity"
                icon={<Shield className="h-4 w-4" />}
                title={t(K.settings.profile.identityTitle)}
                description={t(K.settings.profile.identityDesc)}
              >
                <div className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-surface-muted p-4 sm:flex-row sm:items-center">
                  <UserAvatar src={user?.image} name={user?.name} email={user?.email} size="xl" />
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-text-primary">
                      {user?.name || t(K.settings.profile.standardUser)}
                    </h3>
                    <p className="truncate text-[13px] text-text-secondary">{user?.email}</p>
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {t(K.settings.profile.authenticated)}
                    </span>
                  </div>
                </div>
              </SettingsSection>

              <SettingsSection
                id="theme"
                icon={<Sun className="h-4 w-4" />}
                title={t(K.settings.profile.themeTitle)}
                description={t(K.settings.profile.themeDesc)}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => {
                      setTheme("light");
                      try {
                        localStorage.setItem("theme", "light");
                        document.documentElement.classList.remove("dark");
                        document
                          .querySelector('meta[name="color-scheme"]')
                          ?.setAttribute("content", "light");
                      } catch {}
                    }}
                    className={cn(
                      "group flex flex-col gap-3 rounded-xl border p-3.5 text-left transition-[background-color,border-color] duration-150",
                      theme === "light" || (!theme && resolvedTheme === "light")
                        ? "border-brand bg-brand-subtle/35 ring-1 ring-brand/30"
                        : "border-border-subtle bg-surface hover:border-border-strong",
                    )}
                  >
                    <div className="flex h-14 w-full flex-col justify-between rounded-lg border border-[#e3e0d6] bg-[#f6f5f0] p-2">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#1e40af]" />
                        <span className="h-1.5 w-10 rounded bg-[#18181b]/20" />
                      </div>
                      <div className="h-5 w-full rounded border border-[#e3e0d6] bg-[#ffffff]" />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                        <Sun className="h-3.5 w-3.5 text-warning" />
                        {t(K.settings.profile.light)}
                      </span>
                      {(theme === "light" || (!theme && resolvedTheme === "light")) && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-brand" />
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTheme("dark");
                      try {
                        localStorage.setItem("theme", "dark");
                        document.documentElement.classList.add("dark");
                        document
                          .querySelector('meta[name="color-scheme"]')
                          ?.setAttribute("content", "dark");
                      } catch {}
                    }}
                    className={cn(
                      "group flex flex-col gap-3 rounded-xl border p-3.5 text-left transition-[background-color,border-color] duration-150",
                      theme === "dark"
                        ? "border-brand bg-brand-subtle/35 ring-1 ring-brand/30"
                        : "border-border-subtle bg-surface hover:border-border-strong",
                    )}
                  >
                    <div className="flex h-14 w-full flex-col justify-between rounded-lg border border-[#242b38] bg-[#0b0e14] p-2">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#60a5fa]" />
                        <span className="h-1.5 w-10 rounded bg-[#f4f4f5]/25" />
                      </div>
                      <div className="h-5 w-full rounded border border-[#242b38] bg-[#12161f]" />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                        <Moon className="h-3.5 w-3.5 text-brand" />
                        {t(K.settings.profile.dark)}
                      </span>
                      {theme === "dark" && <CheckCircle2 className="h-3.5 w-3.5 text-brand" />}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTheme("system");
                      try {
                        localStorage.setItem("theme", "system");
                        const prefersDark = window.matchMedia(
                          "(prefers-color-scheme: dark)",
                        ).matches;
                        if (prefersDark) {
                          document.documentElement.classList.add("dark");
                        } else {
                          document.documentElement.classList.remove("dark");
                        }
                        document
                          .querySelector('meta[name="color-scheme"]')
                          ?.setAttribute("content", "light dark");
                      } catch {}
                    }}
                    className={cn(
                      "group flex flex-col gap-3 rounded-xl border p-3.5 text-left transition-[background-color,border-color] duration-150",
                      theme === "system"
                        ? "border-brand bg-brand-subtle/35 ring-1 ring-brand/30"
                        : "border-border-subtle bg-surface hover:border-border-strong",
                    )}
                  >
                    <div className="grid h-14 w-full grid-cols-2 overflow-hidden rounded-lg border border-border-subtle">
                      <div className="flex flex-col justify-between bg-[#f6f5f0] p-1.5">
                        <span className="h-1.5 w-5 rounded bg-[#1e40af]" />
                        <span className="h-4 w-full rounded bg-white" />
                      </div>
                      <div className="flex flex-col justify-between bg-[#0b0e14] p-1.5">
                        <span className="h-1.5 w-5 rounded bg-[#60a5fa]" />
                        <span className="h-4 w-full rounded bg-[#12161f]" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                        <Monitor className="h-3.5 w-3.5 text-text-secondary" />
                        {t(K.settings.profile.system)}
                      </span>
                      {theme === "system" && <CheckCircle2 className="h-3.5 w-3.5 text-brand" />}
                    </div>
                  </button>
                </div>
              </SettingsSection>

              <SettingsSection
                id="language"
                icon={<Languages className="h-4 w-4" />}
                title={t(K.settings.language.title)}
                description={t(K.settings.language.description)}
              >
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="display-language">{t(K.settings.language.label)}</Label>
                    <select
                      id="display-language"
                      value={locale}
                      onChange={(e) => setLocale(e.target.value as typeof locale)}
                      className="mt-1.5 w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-text-primary transition-colors focus:border-brand focus:outline-none"
                    >
                      {localeKeys.map((key) => (
                        <option key={key} value={key}>
                          {locales[key].nativeLabel}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-xs text-text-muted">
                      {t(K.settings.language.helper)}
                    </p>
                  </div>
                </div>
              </SettingsSection>

              <SettingsSection
                id="notifications"
                icon={<Bell className="h-4 w-4" />}
                title={t(K.settings.profile.notifTitle)}
                description={t(K.settings.profile.notifDesc)}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted p-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface text-text-muted">
                        <Smartphone className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-text-primary">
                          {t(K.settings.profile.inAppTitle)}
                        </p>
                        <p className="text-[11px] text-text-muted">
                          {t(K.settings.profile.inAppDesc)}
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={inAppAlerts}
                      onChange={(checked) => savePreferences(emailAlerts, checked)}
                      disabled={savingPreferences}
                      aria-label={t(K.settings.profile.inAppTitle)}
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted p-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface text-text-muted">
                        <Mail className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-text-primary">
                          {t(K.settings.profile.emailTitle)}
                        </p>
                        <p className="text-[11px] text-text-muted">
                          {t(K.settings.profile.emailDesc, { email: user.email ?? "" })}
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={emailAlerts}
                      onChange={(checked) => savePreferences(checked, inAppAlerts)}
                      disabled={savingPreferences}
                      aria-label={t(K.settings.profile.emailTitle)}
                    />
                  </div>
                </div>
              </SettingsSection>

              <SettingsSection
                id="takeout"
                icon={<Download className="h-4 w-4" />}
                title={t(K.settings.profile.takeoutTitle)}
                description={t(K.settings.profile.takeoutDesc)}
              >
                <div className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-surface-muted p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-[13px] font-semibold text-text-primary">
                      {t(K.settings.profile.takeoutItem)}
                    </p>
                    <p className="text-xs text-text-muted">
                      {t(K.settings.profile.takeoutItemDesc)}
                    </p>
                  </div>
                  <Button
                    onClick={handleDownloadTakeout}
                    disabled={isDownloadingTakeout}
                    className="shrink-0"
                  >
                    {isDownloadingTakeout ? (
                      <LoadingSpinner className="w-4 h-4 mr-2" />
                    ) : (
                      <Download className="w-4 h-4 mr-2" />
                    )}
                    {isDownloadingTakeout
                      ? t(K.settings.profile.exporting)
                      : t(K.settings.profile.exportAll)}
                  </Button>
                </div>
              </SettingsSection>
            </>
          )}

          {/* Security: app lock, master password, sessions and audit activity. */}
          {activeTab === "security" && (
            <>
              <SettingsSection
                id="app-lock"
                icon={<ShieldCheck className="h-4 w-4" />}
                title={t(K.settings.security.appLockTitle)}
                description={t(K.settings.security.appLockDesc)}
                badge={
                  <Badge variant={appLockEnabled ? "success" : "default"}>
                    {appLockEnabled
                      ? t(K.settings.security.enabled)
                      : t(K.settings.security.disabled)}
                  </Badge>
                }
              >
                <div className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-surface-muted p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-text-primary">
                      {t(K.settings.security.appLockBodyTitle)}
                    </p>
                    <p className="mt-0.5 max-w-lg text-xs text-text-muted">
                      {t(K.settings.security.appLockBodyDesc)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge variant={appLockHasPin ? "success" : "default"}>
                        {appLockHasPin
                          ? t(K.settings.security.pinSet)
                          : t(K.settings.security.pinNotSet)}
                      </Badge>
                      <Badge variant={appLockHasPasskey ? "success" : "default"}>
                        {appLockHasPasskey
                          ? t(K.settings.security.passkeySet)
                          : t(K.settings.security.passkeyNotSet)}
                      </Badge>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={appLockEnabled}
                    aria-label={t(K.settings.security.toggleAria)}
                    onClick={() => handleAppLockToggle(!appLockEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      appLockEnabled ? "border-brand bg-brand" : "border-border bg-surface-elevated"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full shadow-fluent-2 transition-transform ${
                        appLockEnabled ? "translate-x-6 bg-white" : "translate-x-1 bg-text-muted"
                      }`}
                    />
                  </button>
                </div>

                {/* App lock credential management and cleanup */}
                <div className="mt-3 flex flex-wrap items-center gap-2 pt-2">
                  <Button
                    size="sm"
                    variant={appLockHasPin ? "secondary" : "primary"}
                    onClick={() => {
                      setPinError(null);
                      setNewPin("");
                      setConfirmPin("");
                      setShowPinModal(true);
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {appLockHasPin
                      ? t(K.settings.security.changePin)
                      : t(K.settings.security.setPin)}
                  </Button>
                  {appLockHasPin && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger hover:bg-danger/10 hover:text-danger"
                      onClick={handleClearPin}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t(K.settings.security.removePin)}
                    </Button>
                  )}
                  {appLockHasPasskey && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger hover:bg-danger/10 hover:text-danger"
                      onClick={handleClearPasskey}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t(K.settings.security.removePasskey)}
                    </Button>
                  )}
                  {(appLockHasPin || appLockHasPasskey) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger hover:bg-danger-subtle hover:text-danger font-medium ml-auto"
                      onClick={handleClearAllAppLock}
                    >
                      {t(K.settings.security.resetAll)}
                    </Button>
                  )}
                </div>
              </SettingsSection>

              <SettingsSection
                id="master-password"
                icon={<KeyRound className="h-4 w-4" />}
                title={t(K.settings.security.masterPasswordTitle)}
                description={t(K.settings.security.masterPasswordDesc)}
                badge={
                  <Badge variant={hasVault ? "success" : "default"}>
                    {hasVault ? t(K.settings.security.configured) : t(K.settings.security.notSetUp)}
                  </Badge>
                }
              >
                <MasterPasswordManager hasVault={hasVault} />
              </SettingsSection>

              <SettingsSection
                id="pdf-passwords"
                icon={<KeyRound className="h-4 w-4" />}
                title={t(K.settings.security.pdfTitle)}
                description={t(K.settings.security.pdfDesc)}
              >
                <PdfPasswordSettings />
              </SettingsSection>

              <SettingsSection
                id="sessions"
                icon={<ShieldCheck className="h-4 w-4" />}
                title={t(K.settings.security.sessionsTitle)}
                description={t(K.settings.security.sessionsDesc)}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-text-secondary">
                    {t(K.settings.security.sessionsBody)}
                  </p>
                  <Button
                    variant="secondary"
                    onClick={handleRevokeSessions}
                    disabled={revokingSessions}
                  >
                    {revokingSessions
                      ? t(K.settings.security.revoking)
                      : t(K.settings.security.signOutAll)}
                  </Button>
                </div>
              </SettingsSection>

              <SettingsSection
                id="security-activity"
                icon={<Activity className="h-4 w-4" />}
                title={t(K.settings.security.activityTitle)}
                description={t(K.settings.security.activityDesc)}
              >
                {securityEvents.length ? (
                  <div className="divide-y divide-border-subtle">
                    {securityEvents.map((event) => (
                      <div
                        key={`${event.source}-${event.id}`}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-text-primary">
                            {event.action.replaceAll("_", " ").toLowerCase()}
                          </p>
                          <p className="text-xs text-text-muted">
                            {event.source === "CREDENTIALS"
                              ? t(K.settings.security.credentialVault)
                              : t(K.settings.security.account)}
                          </p>
                        </div>
                        <time className="shrink-0 text-xs text-text-muted">
                          {formatDateTime(event.createdAt)}
                        </time>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-text-muted">{t(K.settings.security.noActivity)}</p>
                )}
              </SettingsSection>
            </>
          )}

          {/* 2. Google Drive Tab */}
          {activeTab === "drive" && (
            <>
              <SettingsSection
                id="storage"
                icon={<Cloud className="h-4 w-4" />}
                title={t(K.settings.drive.storageTitle)}
                description={t(K.settings.drive.storageDesc)}
                badge={
                  <Badge variant={isConnected ? "success" : "default"}>
                    <div
                      className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-success" : "bg-text-muted"}`}
                    />
                    {isConnected ? t(K.settings.drive.connected) : t(K.settings.drive.disconnected)}
                  </Badge>
                }
              >
                {isConnected ? (
                  <div className="space-y-4">
                    <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted">
                      <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                        <span className="text-text-muted">{t(K.settings.drive.rootFolder)}</span>
                        <span className="truncate font-mono text-text-secondary">
                          {connection.rootFolderId || "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                        <span className="text-text-muted">{t(K.settings.drive.docsFolder)}</span>
                        <span className="truncate font-mono text-text-secondary">
                          {connection.docsFolderId || "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                        <span className="text-text-muted">{t(K.settings.drive.lastSync)}</span>
                        <span className="text-text-secondary">
                          {connection.lastSyncedAt
                            ? formatDateTime(connection.lastSyncedAt)
                            : t(K.settings.drive.never)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`https://drive.google.com/drive/folders/${connection.docsFolderId || connection.rootFolderId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary h-9 px-3.5 text-[13px]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        <span>{t(K.settings.drive.openDrive)}</span>
                      </a>

                      <Button variant="danger" onClick={handleDisconnect} disabled={disconnecting}>
                        {disconnecting ? (
                          <LoadingSpinner className="w-4 h-4" />
                        ) : (
                          <Unplug className="w-4 h-4" />
                        )}
                        {disconnecting
                          ? t(K.settings.drive.disconnecting)
                          : t(K.settings.drive.disconnect)}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs leading-relaxed text-text-secondary">
                      {t(K.settings.drive.connectDescPre)}
                    </p>
                    <Button onClick={handleConnect} disabled={connecting}>
                      {connecting ? (
                        <LoadingSpinner className="w-4 h-4" />
                      ) : (
                        <Cloud className="w-4 h-4" />
                      )}
                      {connecting
                        ? t(K.settings.drive.connecting)
                        : t(K.settings.drive.connectDrive)}
                    </Button>
                  </div>
                )}
              </SettingsSection>

              <SettingsSection
                id="sync-status"
                icon={<HardDrive className="h-4 w-4" />}
                title={t(K.settings.drive.syncTitle)}
                description={t(K.settings.drive.syncDesc)}
                badge={
                  <Badge variant={isConnected ? "success" : "default"}>
                    <div
                      className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-success" : "bg-text-muted"}`}
                    />
                    {isConnected ? t(K.settings.drive.connected) : t(K.settings.drive.disconnected)}
                  </Badge>
                }
              >
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <MetricTile
                    label={t(K.settings.drive.synced)}
                    value={syncStats.synced}
                    tone="success"
                    icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  />
                  <MetricTile
                    label={t(K.settings.drive.pending)}
                    value={syncStats.pending}
                    tone="warning"
                    icon={<Clock className="h-3.5 w-3.5" />}
                  />
                  <MetricTile
                    label={t(K.settings.drive.failed)}
                    value={syncStats.failed}
                    tone="danger"
                    icon={<AlertTriangle className="h-3.5 w-3.5" />}
                  />
                  <MetricTile
                    label={t(K.settings.drive.conflicts)}
                    value={syncConflicts.length}
                    tone="brand"
                    icon={<ShieldCheck className="h-3.5 w-3.5" />}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button onClick={handleSync} disabled={syncing || !isConnected}>
                    {syncing ? (
                      <LoadingSpinner className="w-4 h-4" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    {syncing ? t(K.settings.drive.syncing) : t(K.settings.drive.syncNow)}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setShowSyncActivity(true)}
                    disabled={recentEvents.length === 0}
                  >
                    <Clock className="w-4 h-4" />
                    {t(K.settings.drive.viewActivity)}
                  </Button>
                </div>

                {syncConflicts.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-medium text-text-muted">
                      {syncConflicts.length === 1
                        ? t(K.settings.drive.conflictsCountOne, {
                            n: syncConflicts.length,
                          })
                        : t(K.settings.drive.conflictsCountMany, {
                            n: syncConflicts.length,
                          })}
                    </p>
                    {syncConflicts.map((doc) => {
                      const isResolving = resolvingConflictId === doc.id;
                      return (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/25 bg-warning-subtle/40 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-text-primary">
                              {doc.name}
                            </p>
                            <p className="mt-0.5 text-xs text-text-muted">
                              {doc.folder?.name ? `${doc.folder.name} • ` : ""}
                              {doc.conflictMeta.vaultyModified && doc.conflictMeta.driveModified
                                ? t(K.settings.drive.conflictVs, {
                                    vaulty: formatDate(doc.conflictMeta.vaultyModified),
                                    drive: formatDate(doc.conflictMeta.driveModified),
                                  })
                                : doc.conflictDetectedAt
                                  ? t(K.settings.drive.conflictDetected, {
                                      date: formatDateTime(doc.conflictDetectedAt),
                                    })
                                  : t(K.settings.drive.conflictGeneric)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              variant="secondary"
                              disabled={isResolving}
                              onClick={() => handleResolveConflict(doc.id, "drive")}
                            >
                              {isResolving ? (
                                <LoadingSpinner className="w-4 h-4" />
                              ) : (
                                <Cloud className="w-4 h-4" />
                              )}
                              {t(K.settings.drive.useDriveVersion)}
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={isResolving}
                              onClick={() => handleResolveConflict(doc.id, "vaulty")}
                            >
                              {isResolving ? (
                                <LoadingSpinner className="w-4 h-4" />
                              ) : (
                                <HardDrive className="w-4 h-4" />
                              )}
                              {t(K.settings.drive.useVaultyVersion)}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </SettingsSection>

              {/* Gmail Sync Details */}
              <SettingsSection
                id="gmail-sync"
                icon={<Mail className="h-4 w-4" />}
                title={t(K.settings.drive.gmailTitle)}
                description={t(K.settings.drive.gmailDesc)}
                badge={
                  <Badge variant={emailSync?.gmail?.status === "CONNECTED" ? "success" : "default"}>
                    <div
                      className={`h-1.5 w-1.5 rounded-full ${
                        emailSync?.gmail?.status === "CONNECTED" ? "bg-success" : "bg-text-muted"
                      }`}
                    />
                    {emailSync?.gmail?.status === "CONNECTED"
                      ? t(K.settings.drive.connected)
                      : t(K.settings.drive.disconnected)}
                  </Badge>
                }
              >
                {emailSync?.gmail?.status === "CONNECTED" ? (
                  <div className="space-y-4">
                    <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted">
                      <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                        <span className="text-text-muted">
                          {t(K.settings.drive.connectedAccount)}
                        </span>
                        <span className="font-medium text-text-primary">
                          {emailSync.gmail.emailAddress}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                        <span className="text-text-muted">{t(K.settings.drive.lastSynced)}</span>
                        <span className="text-text-secondary">
                          {emailSync.gmail.lastSyncedAt
                            ? formatDateTime(emailSync.gmail.lastSyncedAt)
                            : t(K.settings.drive.never)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button onClick={handleSyncGmail} disabled={syncingGmail}>
                        {syncingGmail ? (
                          <LoadingSpinner className="w-4 h-4 mr-1.5" />
                        ) : (
                          <RefreshCw className="w-4 h-4 mr-1.5" />
                        )}
                        {syncingGmail ? t(K.settings.drive.syncing) : t(K.settings.drive.syncGmail)}
                      </Button>

                      <Button
                        variant="secondary"
                        onClick={handleDisconnectGmail}
                        disabled={disconnectingGmail}
                      >
                        <Unplug className="w-4 h-4 mr-1.5" />
                        {t(K.settings.drive.disconnect)}
                      </Button>

                      <Link
                        href="/connections/email-sync"
                        className="btn btn-ghost text-xs text-brand hover:underline ml-auto"
                      >
                        {t(K.settings.drive.viewDiscoveries)}
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-text-muted leading-relaxed">
                      {t(K.settings.drive.gmailConnectDesc)}
                    </p>
                    <a
                      href="/api/integrations/gmail/connect"
                      className="btn btn-primary inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-4 h-4" />
                      {t(K.settings.drive.connectGmail)}
                    </a>
                  </div>
                )}
              </SettingsSection>

              {/* Outlook Sync Details */}
              <SettingsSection
                id="outlook-sync"
                icon={<Mail className="h-4 w-4" />}
                title={t(K.settings.drive.outlookTitle)}
                description={t(K.settings.drive.outlookDesc)}
                badge={
                  <Badge
                    variant={emailSync?.outlook?.status === "CONNECTED" ? "success" : "default"}
                  >
                    <div
                      className={`h-1.5 w-1.5 rounded-full ${
                        emailSync?.outlook?.status === "CONNECTED" ? "bg-success" : "bg-text-muted"
                      }`}
                    />
                    {emailSync?.outlook?.status === "CONNECTED"
                      ? t(K.settings.drive.connected)
                      : t(K.settings.drive.disconnected)}
                  </Badge>
                }
              >
                {emailSync?.outlook?.status === "CONNECTED" ? (
                  <div className="space-y-4">
                    <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted">
                      <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                        <span className="text-text-muted">
                          {t(K.settings.drive.connectedAccount)}
                        </span>
                        <span className="font-medium text-text-primary">
                          {emailSync.outlook.emailAddress}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                        <span className="text-text-muted">{t(K.settings.drive.lastSynced)}</span>
                        <span className="text-text-secondary">
                          {emailSync.outlook.lastSyncedAt
                            ? formatDateTime(emailSync.outlook.lastSyncedAt)
                            : t(K.settings.drive.never)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button onClick={handleSyncOutlook} disabled={syncingOutlook}>
                        {syncingOutlook ? (
                          <LoadingSpinner className="w-4 h-4 mr-1.5" />
                        ) : (
                          <RefreshCw className="w-4 h-4 mr-1.5" />
                        )}
                        {syncingOutlook
                          ? t(K.settings.drive.syncing)
                          : t(K.settings.drive.syncOutlook)}
                      </Button>

                      <Button
                        variant="secondary"
                        onClick={handleDisconnectOutlook}
                        disabled={disconnectingOutlook}
                      >
                        <Unplug className="w-4 h-4 mr-1.5" />
                        {t(K.settings.drive.disconnect)}
                      </Button>

                      <Link
                        href="/connections/email-sync"
                        className="btn btn-ghost text-xs text-brand hover:underline ml-auto"
                      >
                        {t(K.settings.drive.viewDiscoveries)}
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-text-muted leading-relaxed">
                      {t(K.settings.drive.outlookConnectDesc)}
                    </p>
                    <a
                      href="/api/integrations/outlook/connect"
                      className="btn btn-primary inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-4 h-4" />
                      {t(K.settings.drive.connectOutlook)}
                    </a>
                  </div>
                )}
              </SettingsSection>
            </>
          )}

          {/* 3. AI Summary Tab */}
          {activeTab === "ai" && (
            <>
              {stats && (
                <SettingsSection
                  id="ai-summary"
                  icon={<Sparkles className="h-4 w-4" strokeWidth={1.5} />}
                  title={t(K.settings.ai.summaryTitle)}
                  description={t(K.settings.ai.summaryDesc)}
                >
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    <MetricTile
                      label={t(K.settings.ai.totalDocs)}
                      value={stats.totalDocuments}
                      tone="brand"
                      icon={<FileText className="h-3.5 w-3.5" />}
                    />
                    <MetricTile
                      label={t(K.settings.ai.aiReady)}
                      value={stats.aiProcessed}
                      tone="success"
                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    />
                    <MetricTile
                      label={t(K.settings.ai.queued)}
                      value={stats.aiQueued}
                      tone="info"
                      icon={<Clock className="h-3.5 w-3.5" />}
                    />
                    <MetricTile
                      label={t(K.settings.ai.processing)}
                      value={stats.aiProcessing}
                      tone="warning"
                      icon={<RefreshCw className="h-3.5 w-3.5" />}
                    />
                    <MetricTile
                      label={t(K.settings.ai.failed)}
                      value={stats.aiFailed}
                      tone="danger"
                      icon={<AlertOctagon className="h-3.5 w-3.5" />}
                    />
                    <MetricTile
                      label={t(K.settings.ai.notRequested)}
                      value={stats.aiUnprocessed}
                      tone="neutral"
                      icon={<AlertCircle className="h-3.5 w-3.5" />}
                    />
                  </div>

                  {(stats.aiFailed > 0 || stats.aiQueued > 0 || stats.aiProcessing > 0) && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Button onClick={() => handleBatchAi("ALL")} disabled={processingAi}>
                        {processingAi ? (
                          <LoadingSpinner className="w-4 h-4" />
                        ) : (
                          <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                        )}
                        {t(K.settings.ai.processAll)}
                      </Button>
                      {stats.aiFailed > 0 && (
                        <Button
                          variant="secondary"
                          onClick={() => handleBatchAi("FAILED")}
                          disabled={processingAi}
                        >
                          {processingAi ? (
                            <LoadingSpinner className="w-4 h-4" />
                          ) : (
                            <RefreshCw className="w-4 h-4" />
                          )}
                          {t(K.settings.ai.retryFailed, { n: stats.aiFailed })}
                        </Button>
                      )}
                      {(stats.aiQueued > 0 || stats.aiProcessing > 0) && (
                        <Button
                          variant="secondary"
                          onClick={() => handleBatchAi("PENDING")}
                          disabled={processingAi}
                        >
                          {processingAi ? (
                            <LoadingSpinner className="w-4 h-4" />
                          ) : (
                            <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                          )}
                          {t(K.settings.ai.processPending, {
                            n: stats.aiQueued + stats.aiProcessing,
                          })}
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        onClick={handleQueueAllAi}
                        disabled={processingAi || cleaningAi}
                      >
                        {processingAi ? (
                          <LoadingSpinner className="w-4 h-4" />
                        ) : (
                          <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                        )}
                        {t(K.settings.ai.queueUnprocessed)}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setShowAiActivity(true)}
                        disabled={recentAiProcessing.length === 0}
                      >
                        <Clock className="w-4 h-4" />
                        {t(K.settings.ai.viewHistory)}
                      </Button>
                    </div>
                  )}
                </SettingsSection>
              )}

              {stats?.worker && (
                <SettingsSection
                  id="queue-health"
                  icon={<Activity className="h-4 w-4" />}
                  title={t(K.settings.ai.queueTitle)}
                  description={t(K.settings.ai.queueDesc)}
                >
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    <MetricTile
                      label={t(K.settings.ai.queuedJobs)}
                      value={stats.worker.queued}
                      tone="info"
                    />
                    <MetricTile
                      label={t(K.settings.ai.processing)}
                      value={stats.worker.processing}
                      tone="warning"
                    />
                    <MetricTile
                      label={t(K.settings.ai.failed)}
                      value={stats.worker.failed}
                      tone="danger"
                    />
                    <MetricTile
                      label={t(K.settings.ai.retrying)}
                      value={stats.worker.retrying}
                      tone="warning"
                    />
                    <MetricTile
                      label={t(K.settings.ai.avgDuration)}
                      value={`${stats.worker.avgProcessingTimeSeconds}s`}
                    />
                    <MetricTile
                      label={t(K.settings.ai.successRate)}
                      value={`${(stats.worker.successRate * 100).toFixed(1)}%`}
                      tone="success"
                    />
                  </div>
                  {stats.worker.oldestQueuedAt && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-text-muted">
                      <Clock className="h-3.5 w-3.5" />
                      {t(K.settings.ai.oldestQueued, {
                        date: formatDateTime(stats.worker.oldestQueuedAt),
                      })}
                    </p>
                  )}
                </SettingsSection>
              )}
            </>
          )}

          {/* 4. Danger zone Tab */}
          {activeTab === "danger" && (
            <SettingsSection
              id="danger-zone"
              icon={<AlertOctagon className="h-4 w-4" />}
              title={t(K.settings.danger.title)}
              description={t(K.settings.danger.desc)}
              className="border-danger/30"
              tone="danger"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="danger"
                  onClick={() => setShowDeleteDriveDocsModal(true)}
                  disabled={deletingDriveDocs}
                >
                  {deletingDriveDocs ? (
                    <LoadingSpinner className="w-4 h-4" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  {t(K.settings.danger.deleteDriveDocs)}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setShowCleaningAiModal(true)}
                  disabled={cleaningAi}
                >
                  {cleaningAi ? (
                    <LoadingSpinner className="w-4 h-4" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  {t(K.settings.danger.cleanAi)}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setShowDeleteAccountModal(true)}
                  disabled={deletingAccount}
                >
                  {deletingAccount ? (
                    <LoadingSpinner className="w-4 h-4" />
                  ) : (
                    <AlertTriangle className="w-4 h-4" />
                  )}
                  {t(K.settings.danger.deleteAccount)}
                </Button>
              </div>
            </SettingsSection>
          )}
        </div>
      </div>

      {showSyncActivity && (
        <Blade
          open={showSyncActivity}
          onClose={() => setShowSyncActivity(false)}
          title={t(K.settings.blades.syncTitle)}
          description={t(K.settings.blades.syncDesc)}
          icon={<Activity className="h-4 w-4" />}
          size="md"
        >
          <div className="space-y-2">
            {recentEvents.length === 0 ? (
              <EmptyState
                icon={<Clock className="w-10 h-10" />}
                title={t(K.settings.blades.noSync)}
              />
            ) : (
              recentEvents.map((event) => (
                <div
                  key={event.id}
                  className="p-4 rounded-lg bg-surface-muted border border-border-subtle flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-lg ${event.status === "SUCCESS" ? "bg-success-subtle text-success" : event.status === "FAILED" ? "bg-danger-subtle text-danger" : "bg-warning-subtle text-warning"}`}
                    >
                      {getOperationIcon(event.operation)}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text-primary truncate max-w-xs">
                        {event.document?.name || event.folder?.name || t(K.settings.blades.unknown)}
                      </p>
                      <p className="text-xs text-text-muted">
                        {getOperationLabel(event.operation)} • {formatDateTime(event.createdAt)}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={
                      event.status === "SUCCESS"
                        ? "success"
                        : event.status === "FAILED"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {event.status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Blade>
      )}

      {showAiActivity && (
        <Blade
          open={showAiActivity}
          onClose={() => setShowAiActivity(false)}
          title={t(K.settings.blades.aiTitle)}
          description={t(K.settings.blades.aiDesc)}
          icon={<Sparkles className="h-4 w-4" strokeWidth={1.5} />}
          size="md"
        >
          <div className="space-y-2">
            {recentAiProcessing.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="w-10 h-10" strokeWidth={1.5} />}
                title={t(K.settings.blades.noAi)}
              />
            ) : (
              recentAiProcessing.map((record) => (
                <div
                  key={record.id}
                  className="p-4 rounded-lg bg-surface-muted border border-border-subtle flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold text-text-primary truncate max-w-xs">
                      {record.document?.name || t(K.settings.blades.unknownDoc)}
                    </p>
                    <Badge
                      variant={
                        record.status === "COMPLETED"
                          ? "success"
                          : record.status === "FAILED"
                            ? "danger"
                            : record.status === "PROCESSING"
                              ? "warning"
                              : "info"
                      }
                    >
                      {record.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-muted">
                    {formatDateTime(record.createdAt)}
                    {record.processedAt &&
                      ` • ${t(K.settings.blades.completedAt, {
                        date: formatDateTime(record.processedAt),
                      })}`}
                  </p>
                  {record.errorMessage && (
                    <p className="text-xs text-danger bg-danger-subtle/50 p-2 rounded border border-danger/20">
                      {record.errorMessage}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </Blade>
      )}

      {showDeleteAccountModal && (
        <Blade
          open={showDeleteAccountModal}
          onClose={() => setShowDeleteAccountModal(false)}
          title={t(K.settings.blades.deleteAccountTitle)}
          description={t(K.settings.blades.deleteAccountDesc)}
          icon={<AlertOctagon className="h-4 w-4" />}
          size="md"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setShowDeleteAccountModal(false)}
                disabled={deletingAccount}
              >
                <X className="w-4 h-4" />
                {t(K.settings.blades.cancel)}
              </Button>
              <Button variant="danger" onClick={handleDeleteAccount} disabled={deletingAccount}>
                {deletingAccount ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {t(K.settings.blades.deleteEverything)}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">{t(K.settings.blades.deleteAccountBody)}</p>
            <ul className="text-xs text-text-secondary list-disc list-inside space-y-1">
              <li>{t(K.settings.blades.delItem1)}</li>
              <li>{t(K.settings.blades.delItem2)}</li>
              <li>{t(K.settings.blades.delItem3)}</li>
              <li>{t(K.settings.blades.delItem4)}</li>
              <li>{t(K.settings.blades.delItem5)}</li>
            </ul>
            <Alert variant="info">
              {t(K.settings.blades.driveNotAffectedPre)}{" "}
              <strong>{t(K.settings.blades.driveNotAffectedStrong)}</strong>{" "}
              {t(K.settings.blades.driveNotAffectedPost)}
            </Alert>
          </div>
        </Blade>
      )}

      {showDeleteDriveDocsModal && (
        <Blade
          open={showDeleteDriveDocsModal}
          onClose={() => setShowDeleteDriveDocsModal(false)}
          title={t(K.settings.blades.deleteDriveTitle)}
          description={t(K.settings.blades.deleteDriveDesc)}
          icon={<AlertOctagon className="h-4 w-4" />}
          size="md"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setShowDeleteDriveDocsModal(false)}
                disabled={deletingDriveDocs}
              >
                <X className="w-4 h-4" />
                {t(K.settings.blades.cancel)}
              </Button>
              <Button variant="danger" onClick={handleDeleteDriveDocs} disabled={deletingDriveDocs}>
                {deletingDriveDocs ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {t(K.settings.blades.deleteDriveConfirm)}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">
              {t(K.settings.blades.deleteDriveBodyPre)}{" "}
              <strong>{t(K.settings.blades.deleteDriveBodyStrong)}</strong>{" "}
              {t(K.settings.blades.deleteDriveBodyPost)}
            </p>
            <ul className="text-xs text-text-secondary list-disc list-inside space-y-1">
              <li>{t(K.settings.blades.ddItem1)}</li>
              <li>{t(K.settings.blades.ddItem2)}</li>
              <li>{t(K.settings.blades.ddItem3)}</li>
            </ul>
            <Alert variant="warning">{t(K.settings.blades.ddWarning)}</Alert>
          </div>
        </Blade>
      )}

      {showCleaningAiModal && (
        <Blade
          open={showCleaningAiModal}
          onClose={() => setShowCleaningAiModal(false)}
          title={t(K.settings.blades.cleanAiTitle)}
          description={t(K.settings.blades.cleanAiDesc)}
          icon={<AlertOctagon className="h-4 w-4" />}
          size="md"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setShowCleaningAiModal(false)}
                disabled={cleaningAi}
              >
                <X className="w-4 h-4" />
                {t(K.settings.blades.cancel)}
              </Button>
              <Button variant="danger" onClick={handleCleanupAi} disabled={cleaningAi}>
                {cleaningAi ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {t(K.settings.blades.cleanAiConfirm)}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">
              {t(K.settings.blades.cleanAiBodyPre)}{" "}
              <strong>{t(K.settings.blades.cleanAiBodyStrong)}</strong>{" "}
              {t(K.settings.blades.cleanAiBodyPost)}
            </p>
            <ul className="text-xs text-text-secondary list-disc list-inside space-y-1">
              <li>{t(K.settings.blades.caItem1)}</li>
              <li>{t(K.settings.blades.caItem2)}</li>
            </ul>
            <Alert variant="warning">{t(K.settings.blades.caWarning)}</Alert>
          </div>
        </Blade>
      )}

      <Blade
        open={showLockVerify}
        onClose={() => setShowLockVerify(false)}
        title={t(K.settings.blades.lockVerifyTitle)}
        description={t(K.settings.blades.lockVerifyDesc)}
        icon={<ShieldCheck className="h-4 w-4" />}
        size="sm"
        footer={
          <Button variant="ghost" onClick={() => setShowLockVerify(false)}>
            {t(K.settings.blades.cancel)}
          </Button>
        }
      >
        <div className="space-y-4">
          {verifyError && <Alert variant="danger">{verifyError}</Alert>}
          {appLockHasPin && (
            <div className="space-y-2">
              <Label>{t(K.settings.blades.enterPin)}</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={verifyPinValue}
                onChange={(e) => setVerifyPinValue(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="••••"
              />
              <Button
                variant="primary"
                className="w-full"
                disabled={verifyingLock}
                onClick={confirmDisableWithPin}
              >
                {verifyingLock ? t(K.settings.blades.verifying) : t(K.settings.blades.verifyPin)}
              </Button>
            </div>
          )}
          {appLockHasPasskey && (
            <Button
              variant="secondary"
              className="w-full"
              disabled={verifyingLock}
              onClick={confirmDisableWithPasskey}
            >
              {verifyingLock ? t(K.settings.blades.verifying) : t(K.settings.blades.verifyPasskey)}
            </Button>
          )}
        </div>
      </Blade>
      <Blade
        open={showPinModal}
        onClose={() => setShowPinModal(false)}
        title={
          appLockHasPin ? t(K.settings.blades.pinModalChange) : t(K.settings.blades.pinModalSet)
        }
        description={t(K.settings.blades.pinModalDesc)}
        icon={<ShieldCheck className="h-4 w-4" />}
        size="sm"
        footer={
          <Button variant="ghost" onClick={() => setShowPinModal(false)}>
            {t(K.settings.blades.cancel)}
          </Button>
        }
      >
        <form onSubmit={handleSavePin} className="space-y-4">
          {pinError && <Alert variant="danger">{pinError}</Alert>}
          <div className="space-y-2">
            <Label htmlFor="settings-applock-pin">{t(K.settings.blades.pinLabel)}</Label>
            <Input
              id="settings-applock-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="••••"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-confirm-pin">{t(K.settings.blades.confirmPinLabel)}</Label>
            <Input
              id="settings-confirm-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="••••"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={savingPin || newPin.length !== 4 || confirmPin.length !== 4}
          >
            {savingPin ? t(K.settings.blades.savingSyncing) : t(K.settings.blades.savePin)}
          </Button>
        </form>
      </Blade>
    </div>
  );
}
