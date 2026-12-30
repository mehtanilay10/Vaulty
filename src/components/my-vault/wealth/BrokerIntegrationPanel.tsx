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
import { K, useTranslation } from "@/i18n";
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
  {
    labelKey:
      | typeof K.wealth.brokersPanel.statusConnected
      | typeof K.wealth.brokersPanel.statusRefreshRequired
      | typeof K.wealth.brokersPanel.statusDisconnected;
    variant: "success" | "warning" | "default";
  }
> = {
  CONNECTED: { labelKey: K.wealth.brokersPanel.statusConnected, variant: "success" },
  RECONNECT_REQUIRED: {
    labelKey: K.wealth.brokersPanel.statusRefreshRequired,
    variant: "warning",
  },
  DISCONNECTED: { labelKey: K.wealth.brokersPanel.statusDisconnected, variant: "default" },
};

export function BrokerIntegrationPanel({
  initialConnections,
  initialInvestmentAccounts,
  onChanged,
}: BrokerIntegrationPanelProps) {
  const { t, formatDateTime } = useTranslation();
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
      if (!res.ok) throw new Error(t(K.wealth.brokersPanel.loadFailed));
      const data = await res.json();
      const nextConnections = (data.connections || []) as BrokerConnectionDTO[];
      setConnections(nextConnections);
      setAccounts((data.investmentAccounts || []) as InvestmentAccountOption[]);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : t(K.wealth.brokersPanel.loadStatusFailed),
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [toast, t]);

  useEffect(() => {
    if (initialConnections) return;
    let active = true;
    fetch("/api/integrations/brokers")
      .then(async (res) => {
        if (!res.ok) throw new Error(t(K.wealth.brokersPanel.loadFailed));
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
          toast(
            err instanceof Error ? err.message : t(K.wealth.brokersPanel.loadStatusFailed),
            "error",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialConnections, toast, t]);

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
      setFormError(t(K.wealth.brokersPanel.segmentRequired));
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
        throw new Error(data.error || t(K.wealth.brokersPanel.saveFailed));
      }

      if (connectAfterSave && data.connectUrl) {
        window.location.assign(data.connectUrl);
        return;
      }

      toast(
        data.syncResult?.summary
          ? t(K.wealth.brokersPanel.syncedToast, {
              holdings:
                data.syncResult.summary.equityHoldingsCount +
                data.syncResult.summary.mfHoldingsCount,
              trades: data.syncResult.summary.tradesImported,
            })
          : t(K.wealth.brokersPanel.savedToast),
        "success",
      );
      resetForm();
      setActiveTab("connected");
      await loadStatus();
      onChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t(K.wealth.brokersPanel.saveFailed));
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
        throw new Error(data.error || t(K.wealth.brokersPanel.syncFailed));
      }

      if (data.result?.status === "RECONNECT_REQUIRED") {
        toast(data.result.error || t(K.wealth.brokersPanel.sessionExpired), "info");
      } else if (data.result?.summary) {
        const s = data.result.summary;
        toast(
          t(K.wealth.brokersPanel.syncedNowToast, {
            holdings: s.equityHoldingsCount + s.mfHoldingsCount,
            trades: s.tradesImported,
          }),
          "success",
        );
      } else if (data.result?.error) {
        toast(data.result.error, "error");
      }
      await loadStatus();
      onChanged?.();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : t(K.wealth.brokersPanel.syncBrokerFailed),
        "error",
      );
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
        throw new Error(data.error || t(K.wealth.brokersPanel.disconnectFailed));
      }
      toast(t(K.wealth.brokersPanel.disconnectedToast, { label: conn.label }), "success");
      await loadStatus();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : t(K.wealth.brokersPanel.disconnectFailed),
        "error",
      );
    } finally {
      setDisconnectingId(null);
    }
  };

  const handleDelete = async (conn: BrokerConnectionDTO) => {
    const confirmed = await confirmAction({
      title: t(K.wealth.brokersPanel.removeTitle, { label: conn.label }),
      description: t(K.wealth.brokersPanel.removeDesc),
      confirmLabel: t(K.wealth.brokersPanel.removeConfirm),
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
        throw new Error(data.error || t(K.wealth.brokersPanel.removeFailed));
      }
      toast(t(K.wealth.brokersPanel.removedToast, { label: conn.label }), "success");
      await loadStatus();
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : t(K.wealth.brokersPanel.removeFailed), "error");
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
      toast(t(K.wealth.brokersPanel.chooseTarget), "error");
      return;
    }
    if (!csvText.trim()) {
      toast(t(K.wealth.brokersPanel.chooseCsvFile), "error");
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
        throw new Error(data.error || t(K.wealth.brokersPanel.csvImportFailed));
      }
      setCsvResult(data);
      toast(
        t(K.wealth.brokersPanel.csvImportedToast, {
          count: data.importedCount,
          skipped: data.skippedDuplicates,
        }),
        "success",
      );
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : t(K.wealth.brokersPanel.csvFailed), "error");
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
          {editingId ? t(K.wealth.brokersPanel.editBroker) : t(K.wealth.brokersPanel.connectBroker)}
        </Tab>
        <Tab
          value="connected"
          active={activeTab === "connected"}
          onClick={() => setActiveTab("connected")}
          icon={<Link2 className="h-3.5 w-3.5" />}
        >
          {t(K.wealth.brokersPanel.connectedBrokers)}
          {connections.length > 0 ? ` (${connections.length})` : ""}
        </Tab>
      </Tabs>

      {activeTab === "connected" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-text-muted">{t(K.wealth.brokersPanel.connectedDesc)}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowCsvImport((prev) => !prev)}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {showCsvImport
                ? t(K.wealth.brokersPanel.hideCsv)
                : t(K.wealth.brokersPanel.importCsv)}
            </Button>
          </div>

          {showCsvImport && (
            <Card className="p-4 space-y-3 border-brand/25">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    {t(K.wealth.brokersPanel.csvTitle)}
                  </h3>
                  <p className="text-xs text-text-muted">{t(K.wealth.brokersPanel.csvDesc)}</p>
                </div>
              </div>

              <form onSubmit={handleCsvImport} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label className="mb-1 block">{t(K.wealth.brokersPanel.targetAccount)}</Label>
                    <Select
                      value={csvAccountId}
                      onChange={(e) => setCsvAccountId(e.target.value)}
                      className="h-9 w-full"
                    >
                      <option value="">{t(K.wealth.brokersPanel.selectAccountOption)}</option>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} (
                          {acc.type === "MUTUAL_FUND"
                            ? t(K.wealth.brokersPanel.mutualFundShort)
                            : t(K.wealth.brokersPanel.stocksShort)}
                          )
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label className="mb-1 block">{t(K.wealth.brokersPanel.brokerFormat)}</Label>
                    <Select
                      value={csvProviderHint}
                      onChange={(e) =>
                        setCsvProviderHint(e.target.value as "" | "ZERODHA" | "UPSTOX")
                      }
                      className="h-9 w-full"
                    >
                      <option value="">{t(K.wealth.brokersPanel.autoDetect)}</option>
                      <option value="ZERODHA">{t(K.wealth.brokersPanel.zerodhaCsv)}</option>
                      <option value="UPSTOX">{t(K.wealth.brokersPanel.upstoxCsv)}</option>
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
                    {csvFilename ? csvFilename : t(K.wealth.brokersPanel.chooseCsv)}
                  </Button>
                  <span className="text-xs text-text-muted">
                    {t(K.wealth.brokersPanel.csvDuplicatesNote)}
                  </span>
                </div>

                {csvResult && (
                  <Alert variant="success" className="text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {t(K.wealth.brokersPanel.csvResult, {
                        imported: csvResult.importedCount,
                        skipped: csvResult.skippedDuplicates,
                        format: csvResult.detectedFormat,
                      })}
                    </span>
                  </Alert>
                )}

                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={importingCsv || !csvText.trim()}>
                    {importingCsv
                      ? t(K.wealth.brokersPanel.importing)
                      : t(K.wealth.brokersPanel.importCsvTrades)}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-10 text-xs text-text-muted">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t(K.wealth.brokersPanel.loadingConnections)}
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
                          <Badge variant={statusMeta.variant}>{t(statusMeta.labelKey)}</Badge>
                          <Badge variant="info">
                            {conn.authMode === "ANALYTICS_TOKEN"
                              ? t(K.wealth.brokersPanel.analyticsTokenBadge)
                              : t(K.wealth.brokersPanel.dailyOAuthBadge)}
                          </Badge>
                        </div>
                        <p className="font-mono text-[11px] text-text-muted">
                          {conn.brokerUserId
                            ? t(K.wealth.brokersPanel.clientId, { id: conn.brokerUserId })
                            : t(K.wealth.brokersPanel.notAuthorized)}
                          {conn.lastSyncedAt
                            ? ` · ${t(K.wealth.brokersPanel.lastSynced, {
                                date: formatDateTime(conn.lastSyncedAt),
                              })}`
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
                            {needsReconnect
                              ? t(K.wealth.brokersPanel.connectAndSync)
                              : t(K.wealth.brokersPanel.refreshSession)}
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
                            {syncingId === conn.id
                              ? t(K.wealth.brokersPanel.syncing)
                              : t(K.wealth.brokersPanel.syncNow)}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => startEdit(conn)}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          {t(K.common.edit)}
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
                            {t(K.wealth.brokersPanel.disconnect)}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(conn)}
                          disabled={deletingId === conn.id}
                          aria-label={t(K.wealth.brokersPanel.removeAria, { label: conn.label })}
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
                            <span>
                              {t(K.wealth.brokersPanel.stocksLabel, {
                                name: conn.stockAccount.name,
                              })}
                            </span>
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
                            <span>
                              {t(K.wealth.brokersPanel.mfLabel, {
                                name: conn.mfAccount.name,
                              })}
                            </span>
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
              <p className="text-sm font-medium text-text-primary">
                {t(K.wealth.brokersPanel.noBrokersTitle)}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {t(K.wealth.brokersPanel.noBrokersDesc)}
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
                  {t(K.wealth.brokersPanel.connectBrokerBtn)}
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
                {editingId
                  ? t(K.wealth.brokersPanel.editCredsTitle)
                  : t(K.wealth.brokersPanel.addConnTitle)}
              </h3>
              <p className="text-xs text-text-muted">{t(K.wealth.brokersPanel.addConnDesc)}</p>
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
                {t(K.common.cancel)}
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
                <Label className="mb-1 block">{t(K.wealth.brokersPanel.brokerLabel)}</Label>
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
                <Label className="mb-1 block">{t(K.wealth.brokersPanel.connectionLabel)}</Label>
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={
                    provider === "ZERODHA"
                      ? t(K.wealth.brokersPanel.labelPlaceholderZerodha)
                      : t(K.wealth.brokersPanel.labelPlaceholderUpstox)
                  }
                  className="h-9"
                />
              </div>
            </div>

            {provider === "UPSTOX" && (
              <div>
                <Label className="mb-1 block">{t(K.wealth.brokersPanel.authModeLabel)}</Label>
                <Select
                  value={authMode}
                  onChange={(e) => setAuthMode(e.target.value as AuthModeChoice)}
                  className="h-9 w-full"
                >
                  <option value="OAUTH_DAILY">{t(K.wealth.brokersPanel.oauthOption)}</option>
                  <option value="ANALYTICS_TOKEN">
                    {t(K.wealth.brokersPanel.analyticsOption)}
                  </option>
                </Select>
              </div>
            )}

            {authMode === "ANALYTICS_TOKEN" && provider === "UPSTOX" ? (
              <div>
                <Label className="mb-1 block">
                  {t(K.wealth.brokersPanel.analyticsTokenLabel)}
                  {editingId ? t(K.wealth.brokersPanel.analyticsTokenKeepSuffix) : ""}
                </Label>
                <div className="relative">
                  <Input
                    type={showSecret ? "text" : "password"}
                    value={analyticsToken}
                    onChange={(e) => setAnalyticsToken(e.target.value)}
                    placeholder={
                      editingId
                        ? t(K.wealth.brokersPanel.tokenSavedPlaceholder)
                        : t(K.wealth.brokersPanel.tokenPlaceholder)
                    }
                    className="h-9 pr-9 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute inset-y-0 right-2.5 flex items-center text-text-muted hover:text-text-primary"
                    aria-label={
                      showSecret
                        ? t(K.wealth.brokersPanel.hideToken)
                        : t(K.wealth.brokersPanel.showToken)
                    }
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
                    {provider === "ZERODHA"
                      ? t(K.wealth.brokersPanel.kiteApiKey)
                      : t(K.wealth.brokersPanel.upstoxClientId)}
                  </Label>
                  <Input
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      editingId
                        ? t(K.wealth.brokersPanel.apiKeySavedPlaceholder)
                        : t(K.wealth.brokersPanel.apiKeyPlaceholder)
                    }
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div>
                  <Label className="mb-1 block">
                    {provider === "ZERODHA"
                      ? t(K.wealth.brokersPanel.kiteApiSecret)
                      : t(K.wealth.brokersPanel.upstoxClientSecret)}
                  </Label>
                  <div className="relative">
                    <Input
                      type={showSecret ? "text" : "password"}
                      value={apiSecret}
                      onChange={(e) => setApiSecret(e.target.value)}
                      placeholder={
                        editingId
                          ? t(K.wealth.brokersPanel.secretSavedPlaceholder)
                          : t(K.wealth.brokersPanel.secretPlaceholder)
                      }
                      className="h-9 pr-9 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((prev) => !prev)}
                      className="absolute inset-y-0 right-2.5 flex items-center text-text-muted hover:text-text-primary"
                      aria-label={
                        showSecret
                          ? t(K.wealth.brokersPanel.hideSecret)
                          : t(K.wealth.brokersPanel.showSecret)
                      }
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
                {t(K.wealth.brokersPanel.redirectNotePrefix)}{" "}
                {provider === "ZERODHA"
                  ? t(K.wealth.brokersPanel.kiteDeveloper)
                  : t(K.wealth.brokersPanel.upstoxDeveloper)}{" "}
                {t(K.wealth.brokersPanel.redirectNoteSuffix)}{" "}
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
                  {t(K.wealth.brokersPanel.syncStocksLabel)}
                </label>
                {syncStocks && (
                  <Select
                    value={stockAccountId}
                    onChange={(e) => setStockAccountId(e.target.value)}
                    className="h-8 w-full text-xs"
                  >
                    <option value="">{t(K.wealth.brokersPanel.autoCreateStock)}</option>
                    {stockAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {t(K.wealth.brokersPanel.mapTo, { name: acc.name })}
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
                  {t(K.wealth.brokersPanel.syncMfLabel)}
                </label>
                {syncMutualFunds && (
                  <Select
                    value={mfAccountId}
                    onChange={(e) => setMfAccountId(e.target.value)}
                    className="h-8 w-full text-xs"
                  >
                    <option value="">{t(K.wealth.brokersPanel.autoCreateMf)}</option>
                    {mfAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {t(K.wealth.brokersPanel.mapTo, { name: acc.name })}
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
                  {t(K.wealth.brokersPanel.saveSettingsOnly)}
                </Button>
              )}
              <Button type="submit" size="sm" disabled={saving}>
                {saving
                  ? t(K.common.saving)
                  : authMode === "ANALYTICS_TOKEN"
                    ? t(K.wealth.brokersPanel.saveAndSync)
                    : t(K.wealth.brokersPanel.saveAndConnect)}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
