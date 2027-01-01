"use client";

import { Check, Copy, KeyRound, Plug, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Select } from "@/components/ui/Select";
import { K, useTranslation } from "@/i18n";
import { DEFAULT_MCP_SCOPES, MCP_SCOPE_DEFINITIONS } from "@/lib/constants";
import { csrfHeaders } from "@/lib/csrf-client";
import { type McpScope, type McpTokenRecord } from "@/lib/mcp/scopes";
import { listMcpCatalogTools } from "@/lib/mcp/tool-catalog";
import { cn } from "@/lib/utils";
type Underscored<S extends string> = S extends `${infer A}:${infer B}` ? `${A}_${B}` : S;

type McpScopeLabelKey = `agent.mcp.scopes.${Underscored<McpScope>}.label`;
type McpScopeDescKey = `agent.mcp.scopes.${Underscored<McpScope>}.description`;

const scopeLabelKey = (id: McpScope): McpScopeLabelKey =>
  `agent.mcp.scopes.${id.replace(/:/g, "_")}.label` as McpScopeLabelKey;

const scopeDescKey = (id: McpScope): McpScopeDescKey =>
  `agent.mcp.scopes.${id.replace(/:/g, "_")}.description` as McpScopeDescKey;

const noopSubscribe = () => () => {};
const getOriginSnapshot = () => window.location.origin;
const getOriginServerSnapshot = () => "https://vaulty.mnilay.com";

export function McpAccessClient() {
  const { toast, confirmAction } = useFeedback();
  const { t, formatDate, formatDateTime } = useTranslation();
  const [tokens, setTokens] = useState<McpTokenRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<string>("90");
  const [selectedScopes, setSelectedScopes] = useState<McpScope[]>(DEFAULT_MCP_SCOPES);

  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const origin = useSyncExternalStore(noopSubscribe, getOriginSnapshot, getOriginServerSnapshot);

  useEffect(() => {
    let active = true;
    fetch("/api/agent/mcp-tokens")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.tokens)) {
          setNowMs(Date.now());
          setTokens(data.tokens as McpTokenRecord[]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleScope = (scope: McpScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      toast(t(K.agent.mcp.copied), "success");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast(t(K.agent.mcp.copyFailed), "error");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || selectedScopes.length === 0 || creating) return;
    setCreating(true);
    setError(null);
    try {
      const parsedExpiry = expiresInDays === "never" ? null : Number(expiresInDays);
      const res = await fetch("/api/agent/mcp-tokens", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          name: name.trim(),
          scopes: selectedScopes,
          expiresInDays: parsedExpiry,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t(K.agent.mcp.generateFailed));
      }
      setRevealedToken(data.token as string);
      setTokens((prev) => [data.record as McpTokenRecord, ...prev]);
      setName("");
      toast(t(K.agent.mcp.tokenCreatedToast), "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.agent.mcp.generateFailed));
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (token: McpTokenRecord) => {
    const ok = await confirmAction({
      title: t(K.agent.mcp.revokeConfirmTitle, { name: token.name }),
      description: t(K.agent.mcp.revokeConfirmDesc),
      confirmLabel: t(K.agent.mcp.revokeConfirmLabel),
      tone: "danger",
    });
    if (!ok) return;

    setRevokingId(token.id);
    try {
      const res = await fetch(`/api/agent/mcp-tokens/${token.id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t(K.agent.mcp.revokeFailed));
      }
      setTokens((prev) =>
        prev.map((t) => (t.id === token.id ? { ...t, revokedAt: new Date().toISOString() } : t)),
      );
      toast(t(K.agent.mcp.revokedToast, { name: token.name }), "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : t(K.agent.mcp.revokeFailedToast), "error");
    } finally {
      setRevokingId(null);
    }
  };

  const mcpEndpoint = `${origin}/api/mcp`;
  const catalogTools = listMcpCatalogTools();
  const toolsByScope = MCP_SCOPE_DEFINITIONS.map((def) => ({
    def,
    tools: catalogTools.filter((tool) => tool.requiredScope === def.id),
  })).filter((group) => group.tools.length > 0);
  const displayBearer = revealedToken || "<YOUR_VAULTY_MCP_TOKEN>";
  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        vaulty: {
          url: mcpEndpoint,
          headers: {
            Authorization: `Bearer ${displayBearer}`,
          },
        },
      },
    },
    null,
    2,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(K.agent.mcp.title)}
        icon={<Plug className="h-5 w-5" strokeWidth={1.5} />}
      />

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)}>
          <span>{error}</span>
        </Alert>
      )}

      {revealedToken && (
        <Alert variant="success" onDismiss={() => setRevealedToken(null)}>
          <div className="space-y-2">
            <p className="font-semibold">{t(K.agent.mcp.tokenCreatedTitle)}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="block flex-1 break-all rounded-md border border-success/30 bg-surface px-3 py-2 font-mono text-xs text-text-primary">
                {revealedToken}
              </code>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void handleCopy(revealedToken, "revealed")}
                className="shrink-0"
              >
                {copiedKey === "revealed" ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {t(K.agent.mcp.copyToken)}
              </Button>
            </div>
          </div>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Token Generator */}
        <Card className="p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-subtle text-brand">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[14.5px] font-semibold text-text-primary">
                {t(K.agent.mcp.generateTitle)}
              </h2>
              <p className="text-xs text-text-muted">{t(K.agent.mcp.generateSubtitle)}</p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  {t(K.agent.mcp.clientNameLabel)}
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t(K.agent.mcp.clientNamePlaceholder)}
                  maxLength={80}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  {t(K.agent.mcp.expirationLabel)}
                </label>
                <Select value={expiresInDays} onChange={(e) => setExpiresInDays(e.target.value)}>
                  <option value="7">{t(K.agent.mcp.expiry7)}</option>
                  <option value="30">{t(K.agent.mcp.expiry30)}</option>
                  <option value="90">{t(K.agent.mcp.expiry90)}</option>
                  <option value="365">{t(K.agent.mcp.expiry365)}</option>
                  <option value="never">{t(K.agent.mcp.expiryNever)}</option>
                </Select>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-text-secondary">
                  {t(K.agent.mcp.scopesLabel, { n: selectedScopes.length })}
                </label>
                <button
                  type="button"
                  onClick={() => setSelectedScopes(DEFAULT_MCP_SCOPES)}
                  className="text-[11px] font-medium text-brand hover:underline"
                >
                  {t(K.agent.mcp.resetDefaults)}
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MCP_SCOPE_DEFINITIONS.map((scope) => {
                  const checked = selectedScopes.includes(scope.id);
                  return (
                    <button
                      key={scope.id}
                      type="button"
                      onClick={() => toggleScope(scope.id)}
                      aria-pressed={checked}
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors",
                        checked
                          ? "border-brand/40 bg-brand-subtle/35"
                          : "border-border-subtle bg-surface hover:border-border-strong",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                          checked
                            ? "border-brand bg-brand text-white"
                            : "border-border bg-surface text-transparent",
                        )}
                      >
                        <Check className="h-3 w-3" strokeWidth={2.5} />
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-text-primary">
                          <span>{t(scopeLabelKey(scope.id))}</span>
                          {scope.category === "write" && (
                            <Badge variant="warning">{t(K.agent.mcp.writeBadge)}</Badge>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-text-muted">
                          {t(scopeDescKey(scope.id))}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                disabled={!name.trim() || selectedScopes.length === 0 || creating}
              >
                <Plus className="h-4 w-4" />
                {creating ? t(K.agent.mcp.generating) : t(K.agent.mcp.generateBtn)}
              </Button>
            </div>
          </form>
        </Card>

        {/* Right: Configuration & Security */}
        <div className="space-y-4 lg:col-span-5">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-text-primary">
                {t(K.agent.mcp.configTitle)}
              </h2>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void handleCopy(mcpConfigJson, "config-json")}
              >
                {copiedKey === "config-json" ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {t(K.agent.mcp.copyJson)}
              </Button>
            </div>
            <p className="mb-2.5 text-xs text-text-muted">
              {t(K.agent.mcp.endpointLabel)}{" "}
              <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-text-primary">
                {mcpEndpoint}
              </code>
            </p>
            <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-surface-muted/70 p-3 font-mono text-[11px] leading-relaxed text-text-primary">
              {mcpConfigJson}
            </pre>
          </Card>

          <Card className="border-success/25 bg-success/5 p-5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <div className="space-y-1.5 text-xs">
                <h3 className="font-semibold text-text-primary">{t(K.agent.mcp.securityTitle)}</h3>
                <ul className="space-y-1 text-text-secondary">
                  <li>
                    • <strong>{t(K.agent.mcp.securityZeroKnowledge)}</strong>
                  </li>
                  <li>
                    • <strong>{t(K.agent.mcp.securityHashed)}</strong>
                  </li>
                  <li>
                    • <strong>{t(K.agent.mcp.securityAudit)}</strong>
                  </li>
                </ul>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Available Tools Catalog */}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-border-subtle px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-text-primary">
            {t(K.agent.mcp.toolsTitle)}
          </h2>
          <p className="mt-0.5 text-xs text-text-muted">{t(K.agent.mcp.toolsSubtitle)}</p>
        </div>
        <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
          {toolsByScope.map(({ def, tools }) => (
            <div key={def.id} className="space-y-2">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold text-text-primary">
                  {t(scopeLabelKey(def.id))}
                </p>
                <Badge variant={def.category === "write" ? "warning" : "info"}>
                  {def.category === "write"
                    ? t(K.agent.mcp.writeBadge)
                    : t(K.agent.mcp.toolsReadBadge)}
                </Badge>
              </div>
              <p className="text-[11px] leading-snug text-text-muted">{t(scopeDescKey(def.id))}</p>
              <ul className="space-y-1.5">
                {tools.map((tool) => (
                  <li
                    key={tool.toolName}
                    className="rounded-lg border border-border-subtle bg-surface-muted/40 px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="truncate font-mono text-[11px] font-medium text-text-primary">
                        {tool.toolName}
                      </code>
                      <Badge variant={tool.access === "write" ? "warning" : "info"}>
                        {tool.access === "write"
                          ? t(K.agent.mcp.writeBadge)
                          : t(K.agent.mcp.toolsReadBadge)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-text-secondary">
                      {tool.description}
                    </p>
                    {tool.keyParams.length > 0 && (
                      <p className="mt-1 text-[10px] text-text-muted">
                        {t(K.agent.mcp.toolsParamsLabel)}: <code>{tool.keyParams.join(", ")}</code>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      {/* Issued Tokens List */}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-border-subtle px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-text-primary">
            {t(K.agent.mcp.tokensTitle, { n: tokens.length })}
          </h2>
        </div>

        {loading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner className="h-5 w-5 text-brand" />
          </div>
        ) : tokens.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-text-muted">
            {t(K.agent.mcp.noTokens)}
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {tokens.map((tk) => {
              const isRevoked = Boolean(tk.revokedAt);
              const isExpired = Boolean(tk.expiresAt && new Date(tk.expiresAt).getTime() <= nowMs);
              return (
                <div
                  key={tk.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-text-primary">
                        {tk.name}
                      </span>
                      <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-text-secondary">
                        {tk.tokenPrefix}••••
                      </code>
                      {isRevoked ? (
                        <Badge variant="danger">{t(K.agent.mcp.revokedBadge)}</Badge>
                      ) : isExpired ? (
                        <Badge variant="warning">{t(K.agent.mcp.expiredBadge)}</Badge>
                      ) : (
                        <Badge variant="success">{t(K.agent.mcp.activeBadge)}</Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {(Array.isArray(tk.scopes) ? tk.scopes : []).map((s) => (
                        <span
                          key={s}
                          className="rounded border border-border-subtle bg-surface-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-text-secondary"
                        >
                          {s}
                        </span>
                      ))}
                    </div>

                    <p className="text-[11px] text-text-muted">
                      {t(K.agent.mcp.createdAt, {
                        date: formatDate(tk.createdAt),
                      })}
                      {tk.expiresAt
                        ? t(K.agent.mcp.expiresAt, {
                            date: formatDate(tk.expiresAt),
                          })
                        : t(K.agent.mcp.noExpiration)}
                      {tk.lastUsedAt
                        ? t(K.agent.mcp.lastUsed, {
                            date: formatDateTime(tk.lastUsedAt),
                          })
                        : t(K.agent.mcp.neverUsed)}
                    </p>
                  </div>

                  {!isRevoked && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={revokingId === tk.id}
                      onClick={() => void handleRevoke(tk)}
                      className="shrink-0 text-danger hover:bg-danger-subtle"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {revokingId === tk.id ? t(K.agent.mcp.revoking) : t(K.agent.mcp.revoke)}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
