"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  Check,
  Clock3,
  FileText,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  Unplug,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FolderTreeSelect } from "@/components/ui/FolderTreeSelect";
import { Select } from "@/components/ui/Select";
import { StatCard } from "@/components/ui/StatCard";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { formatCurrency } from "@/lib/wealth";

type EmailConnection = {
  emailAddress: string;
  status: "CONNECTED" | "RECONNECT_REQUIRED" | "DISCONNECTED";
  lastSyncedAt: string | null;
  connectedAt: string;
  syncLookbackDays?: number | null;
};

type Account = {
  id: string;
  name: string;
  bankName: string | null;
  type: string;
  currency: string;
};

type Folder = {
  id: string;
  name: string;
  parentId?: string | null;
};

type TransactionCandidate = {
  id: string;
  gmailMessageId: string;
  sourceProvider: "GMAIL" | "OUTLOOK" | "FORWARDING";
  fromAddress: string;
  subject: string | null;
  bankName: string | null;
  merchant: string | null;
  description: string;
  amount: string | number;
  currency: string;
  type:
    | "DEPOSIT"
    | "WITHDRAWAL"
    | "PURCHASE"
    | "SALE"
    | "INTEREST"
    | "DIVIDEND"
    | "FEE"
    | "PAYMENT"
    | "REFUND"
    | "TRANSFER_IN"
    | "TRANSFER_OUT";
  referenceNumber: string | null;
  date: string;
  accountId: string | null;
  status: "PENDING" | "IMPORTED" | "DISMISSED";
  aiConfidence?: number | null;
  aiReason?: string | null;
};

type DocumentCandidate = {
  id: string;
  emailMessageId: string;
  sourceProvider: "GMAIL" | "OUTLOOK" | "FORWARDING";
  fromAddress: string;
  subject: string | null;
  receivedAt: string;
  documentTitle: string;
  documentType: string;
  filename: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  extractedSummary: string | null;
  expiryDate: string | null;
  aiConfidence?: number | null;
  aiReason?: string | null;
  status: "PENDING" | "IMPORTED" | "DISMISSED";
};

type ReminderCandidate = {
  id: string;
  emailMessageId: string;
  sourceProvider: "GMAIL" | "OUTLOOK" | "FORWARDING";
  fromAddress: string;
  subject: string | null;
  receivedAt: string;
  title: string;
  description: string | null;
  category: "PAYMENT" | "SUBSCRIPTION" | "INSURANCE" | "DOCUMENT" | "PERSONAL";
  dueAt: string;
  amount: string | number | null;
  currency: string | null;
  aiConfidence?: number | null;
  aiReason?: string | null;
  status: "PENDING" | "IMPORTED" | "DISMISSED";
};

interface Props {
  initialInboundConfig?: {
    forwardingAddress: string;
    enabled: boolean;
  };
  initialGmailConnection: EmailConnection | null;
  initialGmailHasMore: boolean;
  initialGmailLookbackDays: number;
  initialOutlookConnection: EmailConnection | null;
  initialOutlookHasMore: boolean;
  initialOutlookLookbackDays?: number;
  accounts: Account[];
  folders: Folder[];
  initialCounts: {
    transactions: number;
    documents: number;
    reminders: number;
  };
  initialMessage?: TranslationKey;
  initialError?: TranslationKey;
  readOnlyDemo?: boolean;
}

function suggestedAccount(candidate: TransactionCandidate, accounts: Account[]) {
  if (candidate.accountId) return candidate.accountId;
  if (!candidate.bankName) return "";
  const emailBank = candidate.bankName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const matches = accounts.filter((account) => {
    if (!account.bankName) return false;
    const accountBank = account.bankName.toLowerCase().replace(/[^a-z0-9]/g, "");
    return accountBank.includes(emailBank) || emailBank.includes(accountBank);
  });
  return matches.length === 1 ? matches[0].id : "";
}

export function EmailSyncClient({
  initialInboundConfig,
  initialGmailConnection,
  initialGmailHasMore,
  initialGmailLookbackDays,
  initialOutlookConnection,
  initialOutlookHasMore,
  initialOutlookLookbackDays = 7,
  accounts,
  folders,
  initialMessage,
  initialError,
  readOnlyDemo = false,
}: Props) {
  const router = useRouter();
  const demo = useDemo();
  const isReadOnlyDemo = Boolean(readOnlyDemo || demo.isDemo);
  const { confirmAction } = useFeedback();
  const { t, formatDate, formatDateTime } = useTranslation();
  const [copiedInbound, setCopiedInbound] = useState(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<"transactions" | "documents" | "reminders">(
    "transactions",
  );

  // Connection State
  const [gmailConnection, setGmailConnection] = useState<EmailConnection | null>(
    initialGmailConnection,
  );
  const [gmailHasMore, setGmailHasMore] = useState(initialGmailHasMore);
  const [gmailLookbackDays, setGmailLookbackDays] = useState(String(initialGmailLookbackDays));
  const [gmailBusy, setGmailBusy] = useState<"connect" | "sync" | "disconnect" | null>(null);

  const [outlookConnection, setOutlookConnection] = useState<EmailConnection | null>(
    initialOutlookConnection,
  );
  const [outlookHasMore, setOutlookHasMore] = useState(initialOutlookHasMore);
  const [outlookLookbackDays, setOutlookLookbackDays] = useState(
    String(initialOutlookLookbackDays),
  );
  const [outlookBusy, setOutlookBusy] = useState<"connect" | "sync" | "disconnect" | null>(null);

  // Status & Feedback
  const [message, setMessage] = useState(initialMessage ? t(initialMessage) : "");
  const [error, setError] = useState(initialError ? t(initialError) : "");

  // Transactions State
  const [transactions, setTransactions] = useState<TransactionCandidate[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<Record<string, string>>({});
  const [selectedTxIds, setSelectedTxIds] = useState<Set<string>>(new Set());
  const [txLoading, setTxLoading] = useState(false);
  const [txActingId, setTxActingId] = useState<string | null>(null);
  const [txBulkBusy, setTxBulkBusy] = useState<"commit" | "dismiss" | null>(null);

  // Documents State
  const [documents, setDocuments] = useState<DocumentCandidate[]>([]);
  const [selectedFolders, setSelectedFolders] = useState<Record<string, string>>({});
  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(new Set());
  const [docLoading, setDocLoading] = useState(false);
  const [docActingId, setDocActingId] = useState<string | null>(null);
  const [docBulkBusy, setDocBulkBusy] = useState<"import" | "dismiss" | null>(null);

  // Reminders State
  const [now] = useState(() => Date.now());
  const [reminders, setReminders] = useState<ReminderCandidate[]>([]);
  const [selectedRemIds, setSelectedRemIds] = useState<Set<string>>(new Set());
  const [remLoading, setRemLoading] = useState(false);
  const [remActingId, setRemActingId] = useState<string | null>(null);
  const [remBulkBusy, setRemBulkBusy] = useState<"import" | "dismiss" | null>(null);

  // Load Transactions
  const loadTransactions = useCallback(async () => {
    setTxLoading(true);
    try {
      const response = await fetch("/api/integrations/gmail/imports?status=PENDING", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(t(K.emailSync.loadTxFailed));
      const data = await response.json();
      const list: TransactionCandidate[] = data.imports || [];
      setTransactions(list);
      setSelectedAccounts((prev) => {
        const next = { ...prev };
        for (const item of list) {
          if (!next[item.id]) {
            next[item.id] = suggestedAccount(item, accounts);
          }
        }
        return next;
      });
    } catch (err) {
      console.error("Load transactions error:", err);
    } finally {
      setTxLoading(false);
    }
  }, [accounts, t]);

  // Load Documents
  const loadDocuments = useCallback(async () => {
    setDocLoading(true);
    try {
      const response = await fetch("/api/integrations/email/documents?status=PENDING", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(t(K.emailSync.loadDocsFailed));
      const data = await response.json();
      const list: DocumentCandidate[] = data.documents || [];
      setDocuments(list);
    } catch (err) {
      console.error("Load documents error:", err);
    } finally {
      setDocLoading(false);
    }
  }, [t]);

  // Load Reminders
  const loadReminders = useCallback(async () => {
    setRemLoading(true);
    try {
      const response = await fetch("/api/integrations/email/reminders?status=PENDING", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(t(K.emailSync.loadRemsFailed));
      const data = await response.json();
      const list: ReminderCandidate[] = data.reminders || [];
      setReminders(list);
    } catch (err) {
      console.error("Load reminders error:", err);
    } finally {
      setRemLoading(false);
    }
  }, [t]);

  // Initial Load
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadTransactions();
      void loadDocuments();
      void loadReminders();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadTransactions, loadDocuments, loadReminders]);

  // Clean URL params after OAuth callback
  useEffect(() => {
    if (initialMessage || initialError) {
      router.replace("/connections/email-sync");
    }
  }, [initialMessage, initialError, router]);

  // Gmail Handlers
  const handleConnectGmail = async () => {
    if (isReadOnlyDemo) return;
    setError("");
    setGmailBusy("connect");
    try {
      const response = await fetch("/api/integrations/gmail/connect", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.authUrl)
        throw new Error(data.error || t(K.emailSync.startGoogleAuth));
      window.location.assign(data.authUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(K.emailSync.connectGmailFailed));
      setGmailBusy(null);
    }
  };

  const handleSyncGmail = async () => {
    if (isReadOnlyDemo) return;
    setError("");
    setMessage("");
    setGmailBusy("sync");
    try {
      const response = await fetch("/api/integrations/gmail/sync", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          lookbackDays: Number(gmailLookbackDays),
          continuePage: gmailHasMore,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t(K.emailSync.gmailSyncFailed));
      setGmailHasMore(Boolean(data.hasMore));
      setMessage(
        t(K.emailSync.scanComplete, {
          provider: "Gmail",
          examined: data.messagesExamined,
          tx: data.added || 0,
          docs: data.documentsCount || 0,
          rems: data.remindersCount || 0,
        }),
      );
      await Promise.all([loadTransactions(), loadDocuments(), loadReminders()]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(K.emailSync.gmailSyncFailed));
    } finally {
      setGmailBusy(null);
    }
  };

  const handleDisconnectGmail = async () => {
    if (isReadOnlyDemo) return;
    if (
      !(await confirmAction({
        title: t(K.emailSync.disconnectGmailTitle),
        description: t(K.emailSync.disconnectDesc),
        confirmLabel: t(K.emailSync.disconnectLabel),
      }))
    ) {
      return;
    }

    setError("");
    setGmailBusy("disconnect");
    try {
      const response = await fetch("/api/integrations/gmail/disconnect", {
        method: "POST",
        headers: csrfHeaders(),
      });
      if (!response.ok) throw new Error(t(K.emailSync.disconnectFailed, { provider: "Gmail" }));
      setGmailConnection(null);
      setGmailHasMore(false);
      setMessage(t(K.emailSync.disconnectedMsg, { provider: t(K.emailSync.gmailDisconnected) }));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t(K.emailSync.disconnectFailed, { provider: "Gmail" }),
      );
    } finally {
      setGmailBusy(null);
    }
  };

  // Outlook Handlers
  const handleConnectOutlook = async () => {
    if (isReadOnlyDemo) return;
    setError("");
    setOutlookBusy("connect");
    try {
      const response = await fetch("/api/integrations/outlook/connect", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.authUrl)
        throw new Error(data.error || t(K.emailSync.startMicrosoftAuth));
      window.location.assign(data.authUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(K.emailSync.connectOutlookFailed));
      setOutlookBusy(null);
    }
  };

  const handleSyncOutlook = async () => {
    if (isReadOnlyDemo) return;
    setError("");
    setMessage("");
    setOutlookBusy("sync");
    try {
      const response = await fetch("/api/integrations/outlook/sync", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          lookbackDays: Number(outlookLookbackDays),
          continuePage: outlookHasMore,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t(K.emailSync.outlookSyncFailed));
      setOutlookHasMore(Boolean(data.hasMore));
      setMessage(
        t(K.emailSync.scanComplete, {
          provider: "Outlook",
          examined: data.messagesExamined,
          tx: data.added || 0,
          docs: data.documentsCount || 0,
          rems: data.remindersCount || 0,
        }),
      );
      await Promise.all([loadTransactions(), loadDocuments(), loadReminders()]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(K.emailSync.outlookSyncFailed));
    } finally {
      setOutlookBusy(null);
    }
  };

  const handleDisconnectOutlook = async () => {
    if (isReadOnlyDemo) return;
    if (
      !(await confirmAction({
        title: t(K.emailSync.disconnectOutlookTitle),
        description: t(K.emailSync.disconnectDesc),
        confirmLabel: t(K.emailSync.disconnectLabel),
      }))
    ) {
      return;
    }

    setError("");
    setOutlookBusy("disconnect");
    try {
      const response = await fetch("/api/integrations/outlook/disconnect", {
        method: "POST",
        headers: csrfHeaders(),
      });
      if (!response.ok) throw new Error(t(K.emailSync.disconnectFailed, { provider: "Outlook" }));
      setOutlookConnection(null);
      setOutlookHasMore(false);
      setMessage(t(K.emailSync.disconnectedMsg, { provider: t(K.emailSync.outlookDisconnected) }));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t(K.emailSync.disconnectFailed, { provider: "Outlook" }),
      );
    } finally {
      setOutlookBusy(null);
    }
  };

  // Transaction Actions
  const handleCommitTransaction = async (candidate: TransactionCandidate) => {
    if (isReadOnlyDemo) return;
    const accountId = selectedAccounts[candidate.id];
    if (!accountId) {
      setError(t(K.emailSync.assignAccountError));
      return;
    }
    setError("");
    setTxActingId(candidate.id);
    try {
      const response = await fetch("/api/integrations/gmail/imports/commit", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          items: [{ candidateId: candidate.id, accountId }],
        }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.commitTxFailed));
      setTransactions((prev) => prev.filter((item) => item.id !== candidate.id));
      setMessage(t(K.emailSync.importedTx));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.importFailed));
    } finally {
      setTxActingId(null);
    }
  };

  const handleDismissTransaction = async (candidateId: string) => {
    if (isReadOnlyDemo) return;
    setError("");
    setTxActingId(candidateId);
    try {
      const response = await fetch("/api/integrations/gmail/imports", {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ candidateId, status: "DISMISSED" }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.dismissTxFailed));
      setTransactions((prev) => prev.filter((item) => item.id !== candidateId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.dismissFailed));
    } finally {
      setTxActingId(null);
    }
  };

  const handleCommitAllTransactions = async () => {
    if (isReadOnlyDemo) return;
    const eligible = transactions.filter((t) => Boolean(selectedAccounts[t.id]));
    if (eligible.length === 0) {
      setError(t(K.emailSync.selectAccountError));
      return;
    }
    setError("");
    setTxBulkBusy("commit");
    try {
      const items = eligible.map((t) => ({
        candidateId: t.id,
        accountId: selectedAccounts[t.id],
      }));
      const response = await fetch("/api/integrations/gmail/imports/commit", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ items }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.bulkTxFailed));
      const committedIds = new Set(items.map((i) => i.candidateId));
      setTransactions((prev) => prev.filter((item) => !committedIds.has(item.id)));
      setMessage(t(K.emailSync.importedTxs, { n: items.length }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkImportFailed));
    } finally {
      setTxBulkBusy(null);
    }
  };

  // Transactions Selection & Actions
  const toggleSelectTx = (id: string) => {
    setSelectedTxIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllTx = () => {
    if (selectedTxIds.size === transactions.length) {
      setSelectedTxIds(new Set());
    } else {
      setSelectedTxIds(new Set(transactions.map((t) => t.id)));
    }
  };

  const handleCommitSelectedTransactions = async () => {
    const candidates = transactions.filter((t) => selectedTxIds.has(t.id));
    if (candidates.length === 0) return;

    const unassigned = candidates.find((t) => !selectedAccounts[t.id]);
    if (unassigned) {
      setError(
        t(K.emailSync.assignAccountFor, {
          name: unassigned.description || unassigned.bankName || t(K.emailSync.transactionFallback),
        }),
      );
      return;
    }

    setError("");
    setTxBulkBusy("commit");
    try {
      const items = candidates.map((t) => ({
        candidateId: t.id,
        accountId: selectedAccounts[t.id],
      }));
      const response = await fetch("/api/integrations/gmail/imports/commit", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ items }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.bulkTxFailed));
      const committedIds = new Set(items.map((i) => i.candidateId));
      setTransactions((prev) => prev.filter((item) => !committedIds.has(item.id)));
      setSelectedTxIds((prev) => {
        const next = new Set(prev);
        committedIds.forEach((id) => next.delete(id));
        return next;
      });
      setMessage(t(K.emailSync.importedTxs, { n: items.length }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkImportFailed));
    } finally {
      setTxBulkBusy(null);
    }
  };

  const handleDismissSelectedTransactions = async () => {
    const ids = Array.from(selectedTxIds);
    if (ids.length === 0) return;

    setError("");
    setTxBulkBusy("dismiss");
    try {
      const response = await fetch("/api/integrations/gmail/imports", {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ candidateIds: ids, status: "DISMISSED" }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.bulkTxDismissFailed));
      const dismissedIds = new Set(ids);
      setTransactions((prev) => prev.filter((item) => !dismissedIds.has(item.id)));
      setSelectedTxIds(new Set());
      setMessage(t(K.emailSync.dismissedTxs, { n: ids.length }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkTxDismissFailed));
    } finally {
      setTxBulkBusy(null);
    }
  };

  // Document Actions
  const handleImportDocument = async (doc: DocumentCandidate) => {
    if (isReadOnlyDemo) return;
    setError("");
    setDocActingId(doc.id);
    try {
      const folderId = selectedFolders[doc.id];
      const response = await fetch("/api/integrations/email/documents/import", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id: doc.id, folderId }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.importDocFailed));
      setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
      setMessage(t(K.emailSync.importedDoc, { title: doc.documentTitle }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.docImportFailed));
    } finally {
      setDocActingId(null);
    }
  };

  const handleDismissDocument = async (id: string) => {
    if (isReadOnlyDemo) return;
    setError("");
    setDocActingId(id);
    try {
      const response = await fetch("/api/integrations/email/documents/dismiss", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.dismissDocFailed));
      setDocuments((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.docDismissFailed));
    } finally {
      setDocActingId(null);
    }
  };

  const handleImportAllDocuments = async () => {
    if (isReadOnlyDemo) return;
    if (documents.length === 0) return;
    setError("");
    setDocBulkBusy("import");
    try {
      const response = await fetch("/api/integrations/email/documents/import", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.importAllDocsFailed));
      const data = await response.json();
      setDocuments([]);
      setMessage(t(K.emailSync.importedDocsCount, { n: data.count }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkDocImportFailed));
    } finally {
      setDocBulkBusy(null);
    }
  };

  // Documents Bulk Selection & Actions
  const toggleSelectDoc = (id: string) => {
    setSelectedDocIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllDocs = () => {
    if (selectedDocIds.size === documents.length) {
      setSelectedDocIds(new Set());
    } else {
      setSelectedDocIds(new Set(documents.map((d) => d.id)));
    }
  };

  const handleImportSelectedDocuments = async () => {
    const ids = Array.from(selectedDocIds);
    if (ids.length === 0) return;

    setError("");
    setDocBulkBusy("import");
    try {
      const response = await fetch("/api/integrations/email/documents/import", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ids, folderMapping: selectedFolders }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || t(K.emailSync.importSelectedDocsFailed));
      }
      const data = await response.json();
      const importedIds = new Set(ids);
      setDocuments((prev) => prev.filter((d) => !importedIds.has(d.id)));
      setSelectedDocIds(new Set());
      setMessage(t(K.emailSync.importedDocsDrive, { n: data.count || ids.length }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkDocImportFailed));
    } finally {
      setDocBulkBusy(null);
    }
  };

  const handleDismissSelectedDocuments = async () => {
    const ids = Array.from(selectedDocIds);
    if (ids.length === 0) return;

    setError("");
    setDocBulkBusy("dismiss");
    try {
      const response = await fetch("/api/integrations/email/documents/dismiss", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.dismissSelectedDocsFailed));
      const dismissedIds = new Set(ids);
      setDocuments((prev) => prev.filter((d) => !dismissedIds.has(d.id)));
      setSelectedDocIds(new Set());
      setMessage(t(K.emailSync.dismissedDocs, { n: ids.length }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkDocDismissFailed));
    } finally {
      setDocBulkBusy(null);
    }
  };

  // Reminder Actions
  const toggleSelectReminder = (id: string) => {
    setSelectedRemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllReminders = () => {
    if (selectedRemIds.size === reminders.length) {
      setSelectedRemIds(new Set());
    } else {
      setSelectedRemIds(new Set(reminders.map((r) => r.id)));
    }
  };

  const handleImportSelectedReminders = async () => {
    const ids = Array.from(selectedRemIds);
    if (ids.length === 0) return;

    setError("");
    setRemBulkBusy("import");
    try {
      const response = await fetch("/api/integrations/email/reminders/import", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.importSelectedRemFailed));
      const data = await response.json();
      const importedIds = new Set(ids);
      setReminders((prev) => prev.filter((r) => !importedIds.has(r.id)));
      setSelectedRemIds(new Set());
      setMessage(t(K.emailSync.addedReminders, { n: data.count || ids.length }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkRemImportFailed));
    } finally {
      setRemBulkBusy(null);
    }
  };

  const handleDismissSelectedReminders = async () => {
    const ids = Array.from(selectedRemIds);
    if (ids.length === 0) return;

    setError("");
    setRemBulkBusy("dismiss");
    try {
      const response = await fetch("/api/integrations/email/reminders/dismiss", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.dismissSelectedRemFailed));
      const dismissedIds = new Set(ids);
      setReminders((prev) => prev.filter((r) => !dismissedIds.has(r.id)));
      setSelectedRemIds(new Set());
      setMessage(t(K.emailSync.dismissedReminders, { n: ids.length }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkRemDismissFailed));
    } finally {
      setRemBulkBusy(null);
    }
  };
  const handleImportReminder = async (rem: ReminderCandidate) => {
    if (isReadOnlyDemo) return;
    setError("");
    setRemActingId(rem.id);
    try {
      const response = await fetch("/api/integrations/email/reminders/import", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id: rem.id }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.addRemFailed));
      setReminders((prev) => prev.filter((item) => item.id !== rem.id));
      setMessage(t(K.emailSync.addedReminder, { title: rem.title }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.remImportFailed));
    } finally {
      setRemActingId(null);
    }
  };

  const handleDismissReminder = async (id: string) => {
    if (isReadOnlyDemo) return;
    setError("");
    setRemActingId(id);
    try {
      const response = await fetch("/api/integrations/email/reminders/dismiss", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.dismissRemFailed));
      setReminders((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.remDismissFailed));
    } finally {
      setRemActingId(null);
    }
  };

  const handleImportAllReminders = async () => {
    if (isReadOnlyDemo) return;
    if (reminders.length === 0) return;
    setError("");
    setRemBulkBusy("import");
    try {
      const response = await fetch("/api/integrations/email/reminders/import", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error(t(K.emailSync.importAllRemFailed));
      const data = await response.json();
      setReminders([]);
      setMessage(t(K.emailSync.addedRemindersCalendar, { n: data.count }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.emailSync.bulkRemImportFailed));
    } finally {
      setRemBulkBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {isReadOnlyDemo && (
        <Alert variant="info">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t(K.emailSync.demoNotice)}</span>
          </div>
        </Alert>
      )}
      {message && (
        <Alert variant="success" onDismiss={() => setMessage("")}>
          <span>{message}</span>
        </Alert>
      )}
      {error && (
        <Alert variant="danger" onDismiss={() => setError("")}>
          <span>{error}</span>
        </Alert>
      )}

      {/* Connected Provider Accounts */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
          <Mail className="h-4.5 w-4.5 text-indigo-500" />
          {t(K.emailSync.connectedInboxes)}
        </h2>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Gmail Card */}
          <Card className="p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-red-500/10 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M2 6.5v11A1.5 1.5 0 0 0 3.5 19H6V9.7L12 14l6-4.3V19h2.5a1.5 1.5 0 0 0 1.5-1.5v-11A1.5 1.5 0 0 0 20.5 5H20l-8 5.8L4 5h-.5A1.5 1.5 0 0 0 2 6.5Z"
                    />
                    <path fill="#34A853" d="M18 19h2.5a1.5 1.5 0 0 0 1.5-1.5v-11l-4 2.9V19Z" />
                    <path fill="#FBBC05" d="M2 6.5v11A1.5 1.5 0 0 0 3.5 19H6V9.4l-4-2.9Z" />
                    <path fill="#EA4335" d="M6 9.7 12 14l6-4.3V5h-1.2L12 8.5 7.2 5H6v4.7Z" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-text-primary">
                    {t(K.emailSync.gmailName)}
                  </h3>
                  <p className="text-xs text-text-muted">
                    {gmailConnection ? gmailConnection.emailAddress : t(K.emailSync.readOnlyAccess)}
                  </p>
                </div>
              </div>
              <Badge variant={gmailConnection?.status === "CONNECTED" ? "success" : "default"}>
                {gmailConnection?.status === "CONNECTED"
                  ? t(K.emailSync.connected)
                  : t(K.emailSync.notConnected)}
              </Badge>
            </div>

            {gmailConnection?.status === "CONNECTED" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-text-muted border-t border-border-subtle pt-3">
                  <span>{t(K.emailSync.lastSynced)}</span>
                  <span className="font-medium text-text-secondary">
                    {gmailConnection.lastSyncedAt
                      ? formatDateTime(gmailConnection.lastSyncedAt)
                      : t(K.emailSync.neverSynced)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Select
                    value={gmailLookbackDays}
                    onChange={(e) => setGmailLookbackDays(e.target.value)}
                    disabled={isReadOnlyDemo || Boolean(gmailBusy)}
                    className="text-xs h-8"
                  >
                    {[2, 7, 14, 30, 60, 90, 180].map((days) => (
                      <option key={days} value={days}>
                        {t(K.emailSync.lastNDays, { n: days })}
                      </option>
                    ))}
                  </Select>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSyncGmail}
                    disabled={isReadOnlyDemo || Boolean(gmailBusy)}
                    className="flex-1"
                  >
                    {gmailBusy === "sync" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    {gmailHasMore ? t(K.emailSync.scanNextBatch) : t(K.emailSync.scanInbox)}
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDisconnectGmail}
                    disabled={isReadOnlyDemo || Boolean(gmailBusy)}
                  >
                    <Unplug className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="border-t border-border-subtle pt-3 flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleConnectGmail}
                  disabled={isReadOnlyDemo || Boolean(gmailBusy)}
                >
                  {gmailBusy === "connect" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  )}
                  {t(K.emailSync.connectGmail)}
                </Button>
              </div>
            )}
          </Card>

          {/* Outlook Card */}
          <Card className="p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-blue-500/10 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                    <path
                      fill="#0364B8"
                      d="M14 4h6.5A1.5 1.5 0 0 1 22 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14V4Z"
                    />
                    <path fill="#28A8EA" d="M14 8.5h8v4.5h-8V8.5Z" />
                    <path fill="#0078D4" d="M14 13h8v5.5a1.5 1.5 0 0 1-1.5 1.5H14v-7Z" />
                    <rect x="2" y="6" width="12" height="12" rx="2" fill="#0F6CBD" />
                    <path
                      fill="#FFFFFF"
                      d="M8 9.2c-1.55 0-2.75 1.18-2.75 2.8s1.2 2.8 2.75 2.8 2.75-1.18 2.75-2.8S9.55 9.2 8 9.2Zm0 4.3c-.75 0-1.3-.62-1.3-1.5s.55-1.5 1.3-1.5 1.3.62 1.3 1.5-.55 1.5-1.3 1.5Z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-text-primary">
                    {t(K.emailSync.outlookName)}
                  </h3>
                  <p className="text-xs text-text-muted">
                    {outlookConnection
                      ? outlookConnection.emailAddress
                      : t(K.emailSync.readOnlyAccess)}
                  </p>
                </div>
              </div>
              <Badge variant={outlookConnection?.status === "CONNECTED" ? "success" : "default"}>
                {outlookConnection?.status === "CONNECTED"
                  ? t(K.emailSync.connected)
                  : t(K.emailSync.notConnected)}
              </Badge>
            </div>

            {outlookConnection?.status === "CONNECTED" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-text-muted border-t border-border-subtle pt-3">
                  <span>{t(K.emailSync.lastSynced)}</span>
                  <span className="font-medium text-text-secondary">
                    {outlookConnection.lastSyncedAt
                      ? formatDateTime(outlookConnection.lastSyncedAt)
                      : t(K.emailSync.neverSynced)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Select
                    value={outlookLookbackDays}
                    onChange={(e) => setOutlookLookbackDays(e.target.value)}
                    disabled={isReadOnlyDemo || Boolean(outlookBusy)}
                    className="text-xs h-8"
                  >
                    {[2, 7, 14, 30, 60, 90, 180].map((days) => (
                      <option key={days} value={days}>
                        {t(K.emailSync.lastNDays, { n: days })}
                      </option>
                    ))}
                  </Select>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSyncOutlook}
                    disabled={isReadOnlyDemo || Boolean(outlookBusy)}
                    className="flex-1"
                  >
                    {outlookBusy === "sync" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    {outlookHasMore ? t(K.emailSync.scanNextBatch) : t(K.emailSync.scanInbox)}
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDisconnectOutlook}
                    disabled={isReadOnlyDemo || Boolean(outlookBusy)}
                  >
                    <Unplug className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="border-t border-border-subtle pt-3 flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleConnectOutlook}
                  disabled={isReadOnlyDemo || Boolean(outlookBusy)}
                >
                  {outlookBusy === "connect" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  )}
                  {t(K.emailSync.connectOutlook)}
                </Button>
              </div>
            )}
          </Card>

          {/* Inbound Forwarding Card */}
          <Card className="p-5 flex flex-col justify-between space-y-4 border-violet-500/20 bg-gradient-to-b from-violet-500/5 to-transparent">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-violet-500/10 flex items-center justify-center text-violet-600 dark:text-violet-400 font-bold text-sm">
                  <Mail className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-semibold text-sm text-text-primary">
                      {t(K.emailSync.inboundTitle)}
                    </h3>
                    <Badge
                      variant="violet"
                      className="text-[10px] py-0 px-1.5 border-violet-500/30 text-violet-600 dark:text-violet-400"
                    >
                      {t(K.emailSync.privacyFirst)}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-muted">{t(K.emailSync.noOauth)}</p>
                </div>
              </div>
              <Badge variant={initialInboundConfig?.enabled ? "success" : "default"}>
                {initialInboundConfig?.enabled
                  ? t(K.emailSync.activeBadge)
                  : t(K.emailSync.disabledBadge)}
              </Badge>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-text-muted">{t(K.emailSync.forwardingDesc)}</p>

              <div className="flex items-center gap-2 bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-1.5">
                <code className="text-xs font-mono text-text-primary select-all flex-1 truncate">
                  {initialInboundConfig?.forwardingAddress || "username+token@inbound.example.com"}
                </code>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isReadOnlyDemo}
                  onClick={() => {
                    if (isReadOnlyDemo) return;
                    if (initialInboundConfig?.forwardingAddress) {
                      navigator.clipboard.writeText(initialInboundConfig.forwardingAddress);
                      setCopiedInbound(true);
                      setTimeout(() => setCopiedInbound(false), 2000);
                    }
                  }}
                  className="h-7 px-2 text-xs"
                >
                  {copiedInbound ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500 mr-1" />
                      {t(K.emailSync.copied)}
                    </>
                  ) : (
                    t(K.emailSync.copy)
                  )}
                </Button>
              </div>

              <p className="text-[11px] text-text-muted italic">💡 {t(K.emailSync.pdfHint)}</p>
            </div>
          </Card>
        </div>
      </div>

      {/* Discovery Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label={t(K.emailSync.statTx)}
          value={transactions.length}
          icon={<Wallet className="h-4.5 w-4.5" />}
          hint={t(K.emailSync.statTxHint)}
          tone="emerald"
        />
        <StatCard
          label={t(K.emailSync.statDocs)}
          value={documents.length}
          icon={<FileText className="h-4.5 w-4.5" />}
          hint={t(K.emailSync.statDocsHint)}
          tone="brand"
        />
        <StatCard
          label={t(K.emailSync.statRems)}
          value={reminders.length}
          icon={<BellRing className="h-4.5 w-4.5" />}
          hint={t(K.emailSync.statRemsHint)}
          tone="amber"
        />
      </div>

      {/* Module Tabs */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-border-subtle">
          <button
            type="button"
            onClick={() => setActiveTab("transactions")}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "transactions"
                ? "border-emerald-600 text-emerald-600 dark:text-emerald-400"
                : "border-transparent text-text-muted hover:text-text-primary"
            }`}
          >
            <Wallet className="h-4 w-4" />
            {t(K.emailSync.tabTransactions)}
            {transactions.length > 0 && (
              <span className="ml-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {transactions.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("documents")}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "documents"
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-text-muted hover:text-text-primary"
            }`}
          >
            <FileText className="h-4 w-4" />
            {t(K.emailSync.tabDocuments)}
            {documents.length > 0 && (
              <span className="ml-1 rounded-full bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                {documents.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("reminders")}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "reminders"
                ? "border-amber-600 text-amber-600 dark:text-amber-400"
                : "border-transparent text-text-muted hover:text-text-primary"
            }`}
          >
            <BellRing className="h-4 w-4" />
            {t(K.emailSync.tabReminders)}
            {reminders.length > 0 && (
              <span className="ml-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                {reminders.length}
              </span>
            )}
          </button>
        </div>

        {/* Tab 1: Transactions Content */}
        {activeTab === "transactions" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-muted/40 p-3 rounded-xl border border-border-subtle">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-text-primary">
                <Checkbox
                  checked={transactions.length > 0 && selectedTxIds.size === transactions.length}
                  onChange={toggleSelectAllTx}
                  disabled={isReadOnlyDemo || transactions.length === 0}
                />
                <span>{t(K.emailSync.selectAll, { n: transactions.length })}</span>
              </label>

              {selectedTxIds.size > 0 ? (
                <div className="flex flex-wrap items-center gap-2 animate-in fade-in duration-150">
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md">
                    {t(K.emailSync.selectedCount, { n: selectedTxIds.size })}
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleCommitSelectedTransactions}
                    disabled={isReadOnlyDemo || Boolean(txBulkBusy)}
                  >
                    {txBulkBusy === "commit" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.importSelected, { n: selectedTxIds.size })}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDismissSelectedTransactions}
                    disabled={isReadOnlyDemo || Boolean(txBulkBusy)}
                  >
                    {txBulkBusy === "dismiss" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.dismissSelected)}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedTxIds(new Set())}
                    disabled={isReadOnlyDemo || Boolean(txBulkBusy)}
                  >
                    {t(K.emailSync.clear)}
                  </Button>
                </div>
              ) : (
                transactions.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleCommitAllTransactions}
                    disabled={isReadOnlyDemo || Boolean(txBulkBusy)}
                  >
                    {txBulkBusy === "commit" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.importAllAssigned)}
                  </Button>
                )
              )}
            </div>

            {txLoading ? (
              <div className="card p-8 flex items-center justify-center text-text-muted">
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
                {t(K.emailSync.loadingTransactions)}
              </div>
            ) : transactions.length === 0 ? (
              <EmptyState
                icon={<Inbox className="h-6 w-6" />}
                title={t(K.emailSync.emptyTxTitle)}
                description={t(K.emailSync.emptyTxDesc)}
              />
            ) : (
              <div className="space-y-3">
                {transactions.map((tx) => {
                  const isActing = txActingId === tx.id;
                  const isSelected = selectedTxIds.has(tx.id);
                  const isCredit =
                    tx.type === "DEPOSIT" ||
                    tx.type === "TRANSFER_IN" ||
                    tx.type === "INTEREST" ||
                    tx.type === "DIVIDEND" ||
                    tx.type === "REFUND";

                  return (
                    <Card
                      key={tx.id}
                      className={`feed-item p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                        isSelected ? "border-brand ring-1 ring-brand/20 bg-brand/5" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <Checkbox
                          checked={isSelected}
                          onChange={() => toggleSelectTx(tx.id)}
                          disabled={isReadOnlyDemo}
                          className="mt-2.5 shrink-0"
                          aria-label={t(K.emailSync.selectAria, {
                            name: tx.description || t(K.emailSync.transactionFallback),
                          })}
                        />

                        <div
                          className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isCredit
                              ? "bg-emerald-500/10 text-emerald-600"
                              : "bg-zinc-500/10 text-text-muted"
                          }`}
                        >
                          {isCredit ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </div>

                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-text-primary truncate">
                              {tx.description ||
                                tx.merchant ||
                                tx.bankName ||
                                t(K.emailSync.transactionFallback)}
                            </span>
                            <Badge variant="default">{tx.type}</Badge>
                            <span className="text-xs text-text-muted">{formatDate(tx.date)}</span>
                          </div>

                          <p className="text-xs text-text-muted truncate">
                            {tx.bankName ? `${tx.bankName} • ` : ""}
                            {tx.fromAddress}
                            {tx.referenceNumber
                              ? ` • ${t(K.emailSync.refLabel, { ref: tx.referenceNumber })}`
                              : ""}
                          </p>

                          {tx.aiReason && (
                            <p className="text-[11px] text-text-muted italic truncate">
                              AI: {tx.aiReason} ({(Number(tx.aiConfidence || 0) * 100).toFixed(0)}%)
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                        <span
                          className={`font-semibold text-sm ${
                            isCredit
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-text-primary"
                          }`}
                        >
                          {isCredit ? "+" : "-"}
                          {formatCurrency(Number(tx.amount), tx.currency)}
                        </span>

                        <Select
                          value={selectedAccounts[tx.id] || ""}
                          disabled={isReadOnlyDemo}
                          onChange={(e) =>
                            setSelectedAccounts((prev) => ({
                              ...prev,
                              [tx.id]: e.target.value,
                            }))
                          }
                          className="text-xs h-8 w-40"
                        >
                          <option value="">{t(K.emailSync.selectAccountPlaceholder)}</option>
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.currency})
                            </option>
                          ))}
                        </Select>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleCommitTransaction(tx)}
                          disabled={isReadOnlyDemo || isActing}
                          className="h-8 gap-1.5 text-xs font-medium"
                          title={t(K.emailSync.importTitle)}
                        >
                          {isActing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                          {t(K.emailSync.importBtn)}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleDismissTransaction(tx.id)}
                          disabled={isReadOnlyDemo || isActing}
                          className="h-8 gap-1 text-xs text-text-muted hover:text-danger hover:border-danger/30 hover:bg-danger-subtle transition-colors"
                          title={t(K.emailSync.dismissTitle)}
                        >
                          <X className="h-3.5 w-3.5" />
                          {t(K.emailSync.dismissBtn)}
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Documents Content */}
        {activeTab === "documents" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-muted/40 p-3 rounded-xl border border-border-subtle">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-text-primary">
                <Checkbox
                  checked={documents.length > 0 && selectedDocIds.size === documents.length}
                  onChange={toggleSelectAllDocs}
                  disabled={isReadOnlyDemo || documents.length === 0}
                />
                <span>{t(K.emailSync.selectAll, { n: documents.length })}</span>
              </label>

              {selectedDocIds.size > 0 ? (
                <div className="flex flex-wrap items-center gap-2 animate-in fade-in duration-150">
                  <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-md">
                    {t(K.emailSync.selectedCount, { n: selectedDocIds.size })}
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleImportSelectedDocuments}
                    disabled={isReadOnlyDemo || Boolean(docBulkBusy)}
                  >
                    {docBulkBusy === "import" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.importSelected, { n: selectedDocIds.size })}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDismissSelectedDocuments}
                    disabled={isReadOnlyDemo || Boolean(docBulkBusy)}
                  >
                    {docBulkBusy === "dismiss" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.dismissSelected)}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedDocIds(new Set())}
                    disabled={isReadOnlyDemo || Boolean(docBulkBusy)}
                  >
                    {t(K.emailSync.clear)}
                  </Button>
                </div>
              ) : (
                documents.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleImportAllDocuments}
                    disabled={isReadOnlyDemo || Boolean(docBulkBusy)}
                  >
                    {docBulkBusy === "import" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.importAll, { n: documents.length })}
                  </Button>
                )
              )}
            </div>

            {docLoading ? (
              <div className="card p-8 flex items-center justify-center text-text-muted">
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
                {t(K.emailSync.loadingDocuments)}
              </div>
            ) : documents.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title={t(K.emailSync.emptyDocsTitle)}
                description={t(K.emailSync.emptyDocsDesc)}
              />
            ) : (
              <div className="space-y-3">
                {documents.map((d) => {
                  const isActing = docActingId === d.id;
                  const isSelected = selectedDocIds.has(d.id);
                  return (
                    <Card
                      key={d.id}
                      className={`feed-item p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                        isSelected ? "border-brand ring-1 ring-brand/20 bg-brand/5" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <Checkbox
                          checked={isSelected}
                          onChange={() => toggleSelectDoc(d.id)}
                          disabled={isReadOnlyDemo}
                          className="mt-2.5 shrink-0"
                          aria-label={t(K.emailSync.selectAria, {
                            name: d.documentTitle,
                          })}
                        />

                        <div className="h-9 w-9 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                          <FileText className="h-4 w-4" />
                        </div>

                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-text-primary truncate">
                              {d.documentTitle}
                            </span>
                            <Badge variant="default">{d.documentType}</Badge>
                            {d.expiryDate && (
                              <Badge variant="warning">
                                {t(K.emailSync.expiresBadge, {
                                  date: formatDate(d.expiryDate),
                                })}
                              </Badge>
                            )}
                          </div>

                          <p className="text-xs text-text-muted truncate">
                            {d.fromAddress} •{" "}
                            {t(K.emailSync.receivedLabel, {
                              date: formatDate(d.receivedAt),
                            })}
                            {d.filename
                              ? ` • ${t(K.emailSync.attachmentLabel, { name: d.filename })}`
                              : ""}
                          </p>

                          {d.aiReason && (
                            <p className="text-[11px] text-text-muted italic truncate">
                              AI: {d.aiReason} ({(Number(d.aiConfidence || 0) * 100).toFixed(0)}%)
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                        <FolderTreeSelect
                          folders={folders}
                          value={selectedFolders[d.id] || ""}
                          onChange={(id) =>
                            setSelectedFolders((prev) => ({
                              ...prev,
                              [d.id]: id,
                            }))
                          }
                          rootOptionLabel={t(K.emailSync.defaultFolder)}
                          disabled={isReadOnlyDemo}
                          size="sm"
                          className="w-48"
                        />

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleImportDocument(d)}
                          disabled={isReadOnlyDemo || isActing}
                          className="h-8 gap-1.5 text-xs font-medium"
                        >
                          {isActing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                          ) : (
                            <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                          )}
                          {t(K.emailSync.importToVault)}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleDismissDocument(d.id)}
                          disabled={isReadOnlyDemo || isActing}
                          className="h-8 gap-1 text-xs text-text-muted hover:text-danger hover:border-danger/30 hover:bg-danger-subtle transition-colors"
                          title={t(K.emailSync.dismissTitle)}
                        >
                          <X className="h-3.5 w-3.5" />
                          {t(K.emailSync.dismissBtn)}
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Reminders Content */}
        {activeTab === "reminders" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-muted/40 p-3 rounded-xl border border-border-subtle">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-text-primary">
                <Checkbox
                  checked={reminders.length > 0 && selectedRemIds.size === reminders.length}
                  onChange={toggleSelectAllReminders}
                  disabled={isReadOnlyDemo || reminders.length === 0}
                />
                <span>{t(K.emailSync.selectAll, { n: reminders.length })}</span>
              </label>

              {selectedRemIds.size > 0 ? (
                <div className="flex flex-wrap items-center gap-2 animate-in fade-in duration-150">
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-md">
                    {t(K.emailSync.selectedCount, { n: selectedRemIds.size })}
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleImportSelectedReminders}
                    disabled={isReadOnlyDemo || Boolean(remBulkBusy)}
                  >
                    {remBulkBusy === "import" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.addSelected, { n: selectedRemIds.size })}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDismissSelectedReminders}
                    disabled={isReadOnlyDemo || Boolean(remBulkBusy)}
                  >
                    {remBulkBusy === "dismiss" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.dismissSelected)}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedRemIds(new Set())}
                    disabled={isReadOnlyDemo || Boolean(remBulkBusy)}
                  >
                    {t(K.emailSync.clear)}
                  </Button>
                </div>
              ) : (
                reminders.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleImportAllReminders}
                    disabled={isReadOnlyDemo || Boolean(remBulkBusy)}
                  >
                    {remBulkBusy === "import" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    {t(K.emailSync.addAll, { n: reminders.length })}
                  </Button>
                )
              )}
            </div>

            {remLoading ? (
              <div className="card p-8 flex items-center justify-center text-text-muted">
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
                {t(K.emailSync.loadingReminders)}
              </div>
            ) : reminders.length === 0 ? (
              <EmptyState
                icon={<BellRing className="h-6 w-6" />}
                title={t(K.emailSync.emptyRemTitle)}
                description={t(K.emailSync.emptyRemDesc)}
              />
            ) : (
              <div className="space-y-3">
                {reminders.map((r) => {
                  const isActing = remActingId === r.id;
                  const isSelected = selectedRemIds.has(r.id);
                  const dueDate = new Date(r.dueAt);
                  const isOverdue = dueDate.getTime() < now;

                  return (
                    <Card
                      key={r.id}
                      className={`feed-item p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                        isSelected ? "border-brand ring-1 ring-brand/20 bg-brand/5" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <Checkbox
                          checked={isSelected}
                          onChange={() => toggleSelectReminder(r.id)}
                          disabled={isReadOnlyDemo}
                          className="mt-2.5 shrink-0"
                          aria-label={t(K.emailSync.selectAria, { name: r.title })}
                        />

                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                            isOverdue
                              ? "border-danger/25 bg-danger-subtle text-danger"
                              : "border-warning/25 bg-warning-subtle text-warning"
                          }`}
                        >
                          <Clock3 className="h-4 w-4" />
                        </div>

                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-text-primary truncate">
                              {r.title}
                            </span>
                            <Badge variant={isOverdue ? "danger" : "warning"}>{r.category}</Badge>
                            <span className="font-mono text-xs tabular-nums font-medium text-warning">
                              {t(K.emailSync.dueLabel, {
                                date: formatDate(dueDate),
                              })}
                            </span>
                          </div>

                          <p className="text-xs text-text-muted truncate">
                            {r.description || t(K.emailSync.fromLabel, { address: r.fromAddress })}
                          </p>

                          {r.aiReason && (
                            <p className="text-[11px] text-text-muted italic truncate">
                              AI: {r.aiReason} ({(Number(r.aiConfidence || 0) * 100).toFixed(0)}%)
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                        {r.amount && (
                          <span className="font-mono font-semibold text-sm tabular-nums text-text-primary">
                            {formatCurrency(Number(r.amount), r.currency || "INR")}
                          </span>
                        )}

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleImportReminder(r)}
                          disabled={isReadOnlyDemo || isActing}
                          className="h-8 gap-1.5 text-xs font-medium"
                        >
                          {isActing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                          ) : (
                            <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                          )}
                          {t(K.emailSync.addToReminders)}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleDismissReminder(r.id)}
                          disabled={isReadOnlyDemo || isActing}
                          className="h-8 gap-1 text-xs text-text-muted hover:text-danger hover:border-danger/30 hover:bg-danger-subtle transition-colors"
                          title={t(K.emailSync.dismissTitle)}
                        >
                          <X className="h-3.5 w-3.5" />
                          {t(K.emailSync.dismissBtn)}
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
