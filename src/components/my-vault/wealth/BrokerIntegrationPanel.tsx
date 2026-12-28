"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Unlink,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { csrfHeaders } from "@/lib/csrf-client";
import { formatCurrency } from "@/lib/wealth";
import type { BrokerConnectionDTO } from "@/types";

export interface InvestmentAccountOption {
  id: string;
  name: string;
  type: string;
  broker?: string | null;
  currentBalance: number | string;
  currency: string;
}

interface BrokerIntegrationPanelProps {
  initialConnections?: BrokerConnectionDTO[];
  initialInvestmentAccounts?: InvestmentAccountOption[];
  onChanged?: () => void;
}

type ProviderChoice = "ZERODHA" | "UPSTOX";
type AuthModeChoice = "OAUTH_DAILY" | "ANALYTICS_TOKEN";
type BrokerTab = "connect" | "connected";

const STATUS_BADGE: Record<
  BrokerConnectionDTO["status"],
  { label: string; variant: "success" | "warning" | "default" }
> = {
  CONNECTED: { label: "Connected", variant: "success" },
  RECONNECT_REQUIRED: { label: "Refresh required", variant: "warning" },
  DISCONNECTED: { label: "Disconnected", variant: "default" },
};

export function BrokerIntegrationPanel({
  initialConnections,
  initialInvestmentAccounts,
  onChanged,
}: BrokerIntegrationPanelProps) {
  const { toast, confirmAction } = useFeedback();
  const [connections, setConnections] = useState<BrokerConnectionDTO[]>(initialConnections ?? []);
  const [accounts, setAccounts] = useState<InvestmentAccountOption[]>(
    initialInvestmentAccounts ?? [],
  );
  const [loading, setLoading] = useState(!initialConnections);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Tabs & Add / Edit form state
  const [activeTab, setActiveTab] = useState<BrokerTab>("connect");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [provider, setProvider] = useState<ProviderChoice>("ZERODHA");
  const [label, setLabel] = useState("");
  const [authMode, setAuthMode] = useState<AuthModeChoice>("OAUTH_DAILY");
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [analyticsToken, setAnalyticsToken] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [syncStocks, setSyncStocks] = useState(true);
  const [syncMutualFunds, setSyncMutualFunds] = useState(true);
  const [stockAccountId, setStockAccountId] = useState("");
  const [mfAccountId, setMfAccountId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // CSV Backfill state
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvAccountId, setCsvAccountId] = useState("");
  const [csvProviderHint, setCsvProviderHint] = useState<"" | "ZERODHA" | "UPSTOX">("");
  const [csvText, setCsvText] = useState("");
  const [csvFilename, setCsvFilename] = useState("");
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvResult, setCsvResult] = useState<{
    detectedFormat: string;
    importedCount: number;
    skippedDuplicates: number;
  } | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/integrations/brokers");
      if (!res.ok) throw new Error("Failed to load broker connections.");
      const data = await res.json();
      const nextConnections = (data.connections || []) as BrokerConnectionDTO[];
      setConnections(nextConnections);
      setAccounts((data.investmentAccounts || []) as InvestmentAccountOption[]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load broker status.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (initialConnections) return;
    let active = true;
    fetch("/api/integrations/brokers")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load broker connections.");
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        const nextConnections = (data.connections || []) as BrokerConnectionDTO[];
        setConnections(nextConnections);
        setAccounts((data.investmentAccounts || []) as InvestmentAccountOption[]);
      })
      .catch((err) => {
        if (active) {
          toast(err instanceof Error ? err.message : "Failed to load broker status.", "error");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialConnections, toast]);

  const stockAccounts = accounts.filter((a) => a.type === "STOCK_PORTFOLIO");
  const mfAccounts = accounts.filter((a) => a.type === "MUTUAL_FUND");

  const resetForm = () => {
    setEditingId(null);
    setProvider("ZERODHA");
    setLabel("");
    setAuthMode("OAUTH_DAILY");
    setApiKey("");
    setApiSecret("");
    setAnalyticsToken("");
    setShowSecret(false);
    setSyncStocks(true);
    setSyncMutualFunds(true);
    setStockAccountId("");
    setMfAccountId("");
    setFormError(null);
  };

  const startEdit = (conn: BrokerConnectionDTO) => {
    setEditingId(conn.id);
    setProvider(conn.provider);
    setLabel(conn.label);
    setAuthMode(conn.authMode);
    setApiKey("");
    setApiSecret("");
    setAnalyticsToken("");
    setShowSecret(false);
    setSyncStocks(conn.syncStocks);
    setSyncMutualFunds(conn.syncMutualFunds);
    setStockAccountId(conn.stockAccountId || "");
    setMfAccountId(conn.mfAccountId || "");
    setFormError(null);
    setActiveTab("connect");
  };

  const handleSave = async (e: React.FormEvent, connectAfterSave = true) => {
    e.preventDefault();
    setFormError(null);

    if (!syncStocks && !syncMutualFunds) {
      setFormError("Select at least one segment (Stocks or Mutual Funds) to sync.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/integrations/brokers", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          id: editingId || undefined,
          provider,
          label: label.trim() || undefined,
          authMode: provider === "ZERODHA" ? "OAUTH_DAILY" : authMode,
          apiKey: apiKey.trim() || undefined,
          apiSecret: apiSecret.trim() || undefined,
          analyticsToken: analyticsToken.trim() || undefined,
          syncStocks,
          syncMutualFunds,
          stockAccountId: syncStocks && stockAccountId ? stockAccountId : null,
          mfAccountId: syncMutualFunds && mfAccountId ? mfAccountId : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save broker connection.");
      }

      if (connectAfterSave && data.connectUrl) {
        window.location.assign(data.connectUrl);
        return;
      }

      toast(
        data.syncResult?.summary
          ? `Synced ${data.syncResult.summary.equityHoldingsCount + data.syncResult.summary.mfHoldingsCount} holdings and ${data.syncResult.summary.tradesImported} trades.`
          : "Broker connection saved.",
        "success",
      );
      resetForm();
      setActiveTab("connected");
      await loadStatus();
      onChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save broker connection.");
    } finally {
      setSaving(false);
    }
  };

  const handleSyncNow = async (conn: BrokerConnectionDTO) => {
    setSyncingId(conn.id);
    try {
      const res = await fetch(`/api/integrations/brokers/${conn.id}/sync`, {
        method: "POST",
        headers: csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Sync failed.");
      }

      if (data.result?.status === "RECONNECT_REQUIRED") {
        toast(data.result.error || "Broker session expired. Click Refresh Session.", "info");
      } else if (data.result?.summary) {
        const s = data.result.summary;
        toast(
          `Synced ${s.equityHoldingsCount + s.mfHoldingsCount} holdings and ${s.tradesImported} new trades.`,
          "success",
        );
      } else if (data.result?.error) {
        toast(data.result.error, "error");
      }
      await loadStatus();
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to sync broker.", "error");
    } finally {
      setSyncingId(null);
    }
  };

  const handleDisconnect = async (conn: BrokerConnectionDTO) => {
    setDisconnectingId(conn.id);
    try {
      const res = await fetch(`/api/integrations/brokers/${conn.id}/disconnect`, {
        method: "POST",
        headers: csrfHeaders(),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to disconnect.");
      }
      toast(`${conn.label} disconnected. Existing accounts and trades were kept.`, "success");
      await loadStatus();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to disconnect.", "error");
    } finally {
      setDisconnectingId(null);
    }
  };

  const handleDelete = async (conn: BrokerConnectionDTO) => {
    const confirmed = await confirmAction({
      title: `Remove ${conn.label}?`,
      description:
        "This removes the saved broker credentials. Your synced Wealth accounts and imported transactions will remain.",
      confirmLabel: "Remove connection",
      tone: "danger",
    });
    if (!confirmed) return;

    setDeletingId(conn.id);
    try {
      const res = await fetch(`/api/integrations/brokers/${conn.id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to remove connection.");
      }
      toast(`${conn.label} removed.`, "success");
      await loadStatus();
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to remove connection.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleCsvFile = async (file: File) => {
    setCsvFilename(file.name);
    const text = await file.text();
    setCsvText(text);
    setCsvResult(null);
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvAccountId) {
      toast("Choose a target Stock Portfolio or Mutual Fund account.", "error");
      return;
    }
    if (!csvText.trim()) {
      toast("Select or paste a tradebook CSV file.", "error");
      return;
    }

    setImportingCsv(true);
    setCsvResult(null);
    try {
      const res = await fetch("/api/integrations/brokers/import-csv", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          accountId: csvAccountId,
          csvText,
          provider: csvProviderHint || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to import CSV.");
      }
      setCsvResult(data);
      toast(
        `Imported ${data.importedCount} trades (${data.skippedDuplicates} duplicates skipped).`,
        "success",
      );
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "CSV import failed.", "error");
    } finally {
      setImportingCsv(false);
    }
  };

  const callbackOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";
  const callbackPath =
    provider === "ZERODHA"
      ? "/api/integrations/brokers/zerodha/callback"
      : "/api/integrations/brokers/upstox/callback";

  return (
    <div className="space-y-4">
      <Tabs>
        <Tab
          value="connect"
          active={activeTab === "connect"}
          onClick={() => setActiveTab("connect")}
          icon={<Plus className="h-3.5 w-3.5" />}
        >
          {editingId ? "Edit Broker" : "Connect Broker"}
        </Tab>
        <Tab
          value="connected"
          active={activeTab === "connected"}
          onClick={() => setActiveTab("connected")}
          icon={<Link2 className="h-3.5 w-3.5" />}
        >
          Connected Brokers{connections.length > 0 ? ` (${connections.length})` : ""}
        </Tab>
      </Tabs>

      {activeTab === "connected" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-text-muted">
              Manage authorized Zerodha &amp; Upstox sessions, trigger manual syncs, or backfill
              historical tradebook CSVs.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowCsvImport((prev) => !prev)}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {showCsvImport ? "Hide CSV Backfill" : "Import Tradebook CSV"}
            </Button>
          </div>

          {showCsvImport && (
            <Card className="p-4 space-y-3 border-brand/25">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    Historical Tradebook CSV Backfill
                  </h3>
                  <p className="text-xs text-text-muted">
                    Zerodha Kite API only returns today&apos;s trades and last 7 days of Coin MF
                    orders. Upload your Zerodha Console / Coin / Upstox CSV once to backfill all
                    past trades without duplicates.
                  </p>
                </div>
              </div>

              <form onSubmit={handleCsvImport} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label className="mb-1 block">Target Wealth Account</Label>
                    <Select
                      value={csvAccountId}
                      onChange={(e) => setCsvAccountId(e.target.value)}
                      className="h-9 w-full"
                    >
                      <option value="">Select Stock or Mutual Fund account...</option>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.type === "MUTUAL_FUND" ? "Mutual Fund" : "Stocks"})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label className="mb-1 block">Broker Format</Label>
                    <Select
                      value={csvProviderHint}
                      onChange={(e) =>
                        setCsvProviderHint(e.target.value as "" | "ZERODHA" | "UPSTOX")
                      }
                      className="h-9 w-full"
                    >
                      <option value="">Auto-detect from CSV headers</option>
                      <option value="ZERODHA">Zerodha Console / Coin CSV</option>
                      <option value="UPSTOX">Upstox Tradebook CSV</option>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleCsvFile(file);
                    }}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => csvInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {csvFilename ? csvFilename : "Choose CSV file"}
                  </Button>
                  <span className="text-xs text-text-muted">
                    Duplicates matching existing API or CSV trade IDs are skipped automatically.
                  </span>
                </div>

                {csvResult && (
                  <Alert variant="success" className="text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Imported {csvResult.importedCount} trades ({csvResult.skippedDuplicates}{" "}
                      duplicates skipped) using {csvResult.detectedFormat}.
                    </span>
                  </Alert>
                )}

                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={importingCsv || !csvText.trim()}>
                    {importingCsv ? "Importing..." : "Import CSV Trades"}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-10 text-xs text-text-muted">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading broker connections...
            </div>
          ) : connections.length > 0 ? (
            <div className="space-y-3">
              {connections.map((conn) => {
                const statusMeta = STATUS_BADGE[conn.status] ?? STATUS_BADGE.DISCONNECTED;
                const connectHref =
                  conn.provider === "ZERODHA"
                    ? `/api/integrations/brokers/zerodha/connect?connectionId=${encodeURIComponent(conn.id)}`
                    : `/api/integrations/brokers/upstox/connect?connectionId=${encodeURIComponent(conn.id)}`;
                const isExpired = conn.isTokenExpired;
                const needsReconnect =
                  conn.authMode === "OAUTH_DAILY" &&
                  (conn.status !== "CONNECTED" || !conn.hasAccessToken || isExpired);

                return (
                  <Card key={conn.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-text-primary">{conn.label}</h3>
                          <Badge variant="default">
                            {conn.provider === "ZERODHA" ? "Zerodha Kite" : "Upstox v2"}
                          </Badge>
                          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                          <Badge variant="info">
                            {conn.authMode === "ANALYTICS_TOKEN"
                              ? "1-Yr Analytics Token"
                              : "Daily OAuth"}
                          </Badge>
                        </div>
                        <p className="font-mono text-[11px] text-text-muted">
                          {conn.brokerUserId
                            ? `Client ID: ${conn.brokerUserId}`
                            : "Not authorized yet"}
                          {conn.lastSyncedAt
                            ? ` · Last synced ${new Date(conn.lastSyncedAt).toLocaleString()}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {conn.authMode === "OAUTH_DAILY" && (
                          <a
                            href={connectHref}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-brand-hover"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            {needsReconnect ? "Connect & Sync" : "Refresh Session"}
                          </a>
                        )}
                        {conn.status === "CONNECTED" && !isExpired && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSyncNow(conn)}
                            disabled={syncingId === conn.id}
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${syncingId === conn.id ? "animate-spin" : ""}`}
                            />
                            {syncingId === conn.id ? "Syncing..." : "Sync Now"}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => startEdit(conn)}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        {conn.status !== "DISCONNECTED" && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleDisconnect(conn)}
                            disabled={disconnectingId === conn.id}
                          >
                            <Unlink className="h-3.5 w-3.5" />
                            Disconnect
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(conn)}
                          disabled={deletingId === conn.id}
                          aria-label={`Remove ${conn.label}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger" />
                        </Button>
                      </div>
                    </div>

                    {conn.lastSyncError && (
                      <Alert variant="warning" className="text-xs">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{conn.lastSyncError}</span>
                      </Alert>
                    )}

                    {(conn.stockAccount || conn.mfAccount) && (
                      <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-2.5 text-xs">
                        {conn.stockAccount && (
                          <Link
                            href={`/my-vault/wealth/accounts/${conn.stockAccount.id}`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-muted/60 px-2.5 py-1 text-text-secondary hover:border-brand/40 hover:text-text-primary"
                          >
                            <span>Stocks: {conn.stockAccount.name}</span>
                            <span className="font-mono font-semibold tabular-nums text-text-primary">
                              {formatCurrency(
                                conn.stockAccount.currentBalance,
                                conn.stockAccount.currency,
                              )}
                            </span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                        {conn.mfAccount && (
                          <Link
                            href={`/my-vault/wealth/accounts/${conn.mfAccount.id}`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-muted/60 px-2.5 py-1 text-text-secondary hover:border-brand/40 hover:text-text-primary"
                          >
                            <span>MF: {conn.mfAccount.name}</span>
                            <span className="font-mono font-semibold tabular-nums text-text-primary">
                              {formatCurrency(
                                conn.mfAccount.currentBalance,
                                conn.mfAccount.currency,
                              )}
                            </span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-text-primary">No brokers connected yet</p>
              <p className="mt-1 text-xs text-text-muted">
                Connect Zerodha or Upstox using your own API keys to automatically sync holdings and
                trades.
              </p>
              <div className="mt-4 flex justify-center">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    resetForm();
                    setActiveTab("connect");
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Connect a Broker
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}

      {activeTab === "connect" && (
        <Card className="p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                {editingId ? "Edit Broker Credentials" : "Add Broker Connection"}
              </h3>
              <p className="text-xs text-text-muted">
                Connect Zerodha (Kite Connect) or Upstox (API v2) to store holdings and trades
                locally.
              </p>
            </div>
            {editingId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  resetForm();
                  setActiveTab("connected");
                }}
              >
                Cancel
              </Button>
            )}
          </div>

          {formError && (
            <Alert variant="danger" className="text-xs">
              {formError}
            </Alert>
          )}

          <form onSubmit={(e) => void handleSave(e, true)} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label className="mb-1 block">Broker</Label>
                <Select
                  value={provider}
                  disabled={Boolean(editingId)}
                  onChange={(e) => {
                    const next = e.target.value as ProviderChoice;
                    setProvider(next);
                    if (next === "ZERODHA") setAuthMode("OAUTH_DAILY");
                  }}
                  className="h-9 w-full"
                >
                  <option value="ZERODHA">Zerodha (Kite Connect v3)</option>
                  <option value="UPSTOX">Upstox (Developer API v2)</option>
                </Select>
              </div>
              <div>
                <Label className="mb-1 block">Connection Label</Label>
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={provider === "ZERODHA" ? "e.g. Zerodha Personal" : "e.g. Upstox"}
                  className="h-9"
                />
              </div>
            </div>

            {provider === "UPSTOX" && (
              <div>
                <Label className="mb-1 block">Authentication Mode</Label>
                <Select
                  value={authMode}
                  onChange={(e) => setAuthMode(e.target.value as AuthModeChoice)}
                  className="h-9 w-full"
                >
                  <option value="OAUTH_DAILY">
                    Standard OAuth (Client ID + Secret, expires daily at 3:30 AM IST)
                  </option>
                  <option value="ANALYTICS_TOKEN">
                    Analytics Token (1-year read-only, requires whitelisted static IP in Upstox)
                  </option>
                </Select>
              </div>
            )}

            {authMode === "ANALYTICS_TOKEN" && provider === "UPSTOX" ? (
              <div>
                <Label className="mb-1 block">
                  Upstox Analytics Token {editingId ? "(leave blank to keep existing token)" : ""}
                </Label>
                <div className="relative">
                  <Input
                    type={showSecret ? "text" : "password"}
                    value={analyticsToken}
                    onChange={(e) => setAnalyticsToken(e.target.value)}
                    placeholder={
                      editingId ? "Saved — enter new token to replace" : "Paste Analytics Token"
                    }
                    className="h-9 pr-9 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute inset-y-0 right-2.5 flex items-center text-text-muted hover:text-text-primary"
                    aria-label={showSecret ? "Hide token" : "Show token"}
                  >
                    {showSecret ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label className="mb-1 block">
                    {provider === "ZERODHA" ? "Kite API Key" : "Upstox Client ID (API Key)"}
                  </Label>
                  <Input
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={editingId ? "Saved — leave blank to keep" : "Paste API Key"}
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div>
                  <Label className="mb-1 block">
                    {provider === "ZERODHA" ? "Kite API Secret" : "Upstox Client Secret"}
                  </Label>
                  <div className="relative">
                    <Input
                      type={showSecret ? "text" : "password"}
                      value={apiSecret}
                      onChange={(e) => setApiSecret(e.target.value)}
                      placeholder={editingId ? "Saved — leave blank to keep" : "Paste API Secret"}
                      className="h-9 pr-9 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((prev) => !prev)}
                      className="absolute inset-y-0 right-2.5 flex items-center text-text-muted hover:text-text-primary"
                      aria-label={showSecret ? "Hide secret" : "Show secret"}
                    >
                      {showSecret ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {authMode === "OAUTH_DAILY" && (
              <p className="rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2 text-[11px] text-text-muted">
                Redirect URL to configure in your{" "}
                {provider === "ZERODHA" ? "Kite Developer" : "Upstox Developer"} app:{" "}
                <code className="font-mono text-text-primary">
                  {callbackOrigin}
                  {callbackPath}
                </code>
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2 rounded-lg border border-border-subtle p-3">
                <label className="flex items-center gap-2 text-xs font-medium text-text-primary">
                  <input
                    type="checkbox"
                    checked={syncStocks}
                    onChange={(e) => setSyncStocks(e.target.checked)}
                    className="rounded border-border-strong"
                  />
                  Sync Stock Portfolio (Equity)
                </label>
                {syncStocks && (
                  <Select
                    value={stockAccountId}
                    onChange={(e) => setStockAccountId(e.target.value)}
                    className="h-8 w-full text-xs"
                  >
                    <option value="">Auto-create Stock Portfolio account</option>
                    {stockAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        Map to: {acc.name}
                      </option>
                    ))}
                  </Select>
                )}
              </div>

              <div className="space-y-2 rounded-lg border border-border-subtle p-3">
                <label className="flex items-center gap-2 text-xs font-medium text-text-primary">
                  <input
                    type="checkbox"
                    checked={syncMutualFunds}
                    onChange={(e) => setSyncMutualFunds(e.target.checked)}
                    className="rounded border-border-strong"
                  />
                  Sync Mutual Funds
                </label>
                {syncMutualFunds && (
                  <Select
                    value={mfAccountId}
                    onChange={(e) => setMfAccountId(e.target.value)}
                    className="h-8 w-full text-xs"
                  >
                    <option value="">Auto-create Mutual Fund account</option>
                    {mfAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        Map to: {acc.name}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {editingId && authMode === "OAUTH_DAILY" && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={(e) => void handleSave(e, false)}
                >
                  Save Settings Only
                </Button>
              )}
              <Button type="submit" size="sm" disabled={saving}>
                {saving
                  ? "Saving..."
                  : authMode === "ANALYTICS_TOKEN"
                    ? "Save & Sync Now"
                    : "Save & Connect Broker"}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
