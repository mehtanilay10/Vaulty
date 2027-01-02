"use client";

import { BookOpen, Check, Copy, KeyRound, Plug, Plus, Trash2, Wrench } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { Input } from "@/components/ui/Input";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Select } from "@/components/ui/Select";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import {
  DEFAULT_MCP_SCOPES,
  MCP_MODULE_IDS,
  MCP_SCOPE_DEFINITIONS,
  type McpModuleId,
} from "@/lib/constants";
import { csrfHeaders } from "@/lib/csrf-client";
import { type McpScope, type McpScopeDefinition, type McpTokenRecord } from "@/lib/mcp/scopes";
import { listMcpCatalogTools } from "@/lib/mcp/tool-catalog";
type Underscored<S extends string> = S extends `${infer A}:${infer B}` ? `${A}_${B}` : S;

type McpScopeDescKey = `agent.mcp.scopes.${Underscored<McpScope>}.description`;

const scopeDescKey = (id: McpScope): McpScopeDescKey =>
  `agent.mcp.scopes.${id.replace(/:/g, "_")}.description` as McpScopeDescKey;

// Module titles reuse the app's nav labels so MCP permissions match the rest of Vaulty.
const MCP_MODULE_LABEL_KEYS: Record<McpModuleId, TranslationKey> = {
  documents: K.nav.documents,
  wealth: K.nav.wealth,
  reminders: K.nav.reminders,
  notes: K.nav.notes,
  email: K.nav.emailSync,
  family: K.nav.family,
};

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
  const [createBladeOpen, setCreateBladeOpen] = useState(false);
  const [docsBladeOpen, setDocsBladeOpen] = useState(false);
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

  const closeCreateBlade = () => {
    setCreateBladeOpen(false);
    setRevealedToken(null);
    setError(null);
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

  const moduleScopeGroups = MCP_MODULE_IDS.map((module) => ({
    module,
    scopes: MCP_SCOPE_DEFINITIONS.filter((def) => def.id.startsWith(`${module}:`)),
  })).filter((group) => group.scopes.length > 0);
  const primaryScopeOf = (scopes: McpScopeDefinition[]) =>
    scopes.find((s) => s.category === "read") ?? scopes[0];

  const toolGroups = moduleScopeGroups
    .map((group) => ({
      module: group.module,
      primary: primaryScopeOf(group.scopes),
      tools: catalogTools.filter((tool) => tool.requiredScope.startsWith(`${group.module}:`)),
    }))
    .filter((group) => group.tools.length > 0);
  const displayBearer = revealedToken || "<YOUR_VAULTY_MCP_TOKEN>";
  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        vaulty: {
          type: "http",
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
    <div className="space-y-4">
      <PageHeader
        title={t(K.agent.mcp.title)}
        icon={<Plug className="h-5 w-5" strokeWidth={1.5} />}
      />

      <CommandBar>
        <CommandBarButton
          primary
          icon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => setCreateBladeOpen(true)}
        >
          {t(K.agent.mcp.newConnection)}
        </CommandBarButton>
        <CommandBarDivider />
        <CommandBarButton
          icon={<BookOpen className="h-3.5 w-3.5" />}
          onClick={() => setDocsBladeOpen(true)}
        >
          {t(K.agent.mcp.docsBtn)}
        </CommandBarButton>
      </CommandBar>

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

      {/* New MCP connection blade */}
      <Blade
        open={createBladeOpen}
        onClose={closeCreateBlade}
        title={t(K.agent.mcp.newConnection)}
        description={t(K.agent.mcp.createDesc)}
        icon={<KeyRound className="h-4 w-4" />}
        size="lg"
        footer={
          revealedToken ? (
            <Button onClick={closeCreateBlade}>{t(K.agent.mcp.doneBtn)}</Button>
          ) : undefined
        }
      >
        {revealedToken ? (
          <div className="space-y-3">
            <Alert variant="success">
              <p className="font-semibold">{t(K.agent.mcp.tokenCreatedTitle)}</p>
            </Alert>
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

            <div className="space-y-2 border-t border-border-subtle pt-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-text-primary">
                  {t(K.agent.mcp.configTitle)}
                </h3>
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
              <p className="text-[11px] leading-snug text-text-muted">
                {t(K.agent.mcp.tokenConfigHint)}{" "}
                <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[10px] text-text-primary">
                  {mcpEndpoint}
                </code>
              </p>
              <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-surface-muted/70 p-3 font-mono text-[11px] leading-relaxed text-text-primary">
                {mcpConfigJson}
              </pre>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            {error && (
              <Alert variant="danger" onDismiss={() => setError(null)}>
                <span>{error}</span>
              </Alert>
            )}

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
                {moduleScopeGroups.map((group) => {
                  const primary = primaryScopeOf(group.scopes);
                  return (
                    <div
                      key={group.module}
                      className="rounded-lg border border-border-subtle bg-surface-muted/30 p-3"
                    >
                      <p className="text-xs font-semibold text-text-primary">
                        {t(MCP_MODULE_LABEL_KEYS[group.module])}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-text-muted">
                        {t(scopeDescKey(primary.id))}
                      </p>
                      <div className="mt-2 space-y-0.5">
                        {group.scopes.map((scope) => {
                          const checked = selectedScopes.includes(scope.id);
                          return (
                            <label
                              key={scope.id}
                              className="flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-surface"
                            >
                              <Checkbox
                                checked={checked}
                                onChange={() => toggleScope(scope.id)}
                                className="mt-0.5"
                              />
                              <span className="min-w-0">
                                <span className="block text-[11px] font-medium text-text-primary">
                                  {scope.category === "read"
                                    ? t(K.agent.mcp.toolsReadBadge)
                                    : t(K.agent.mcp.writeBadge)}
                                </span>
                                <span className="block text-[10px] leading-snug text-text-muted">
                                  {t(scopeDescKey(scope.id))}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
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
        )}
      </Blade>

      {/* Supported tools blade */}
      <Blade
        open={docsBladeOpen}
        onClose={() => setDocsBladeOpen(false)}
        title={t(K.agent.mcp.toolsTitle)}
        description={t(K.agent.mcp.toolsSubtitle)}
        icon={<Wrench className="h-4 w-4" />}
        size="xl"
      >
        <div className="space-y-6">
          <div className="space-y-6">
            {toolGroups.map((group) => (
              <div key={group.module} className="space-y-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-text-primary">
                    {t(MCP_MODULE_LABEL_KEYS[group.module])}
                  </p>
                  <Badge variant="info">{group.tools.length}</Badge>
                </div>
                <p className="text-[11px] leading-snug text-text-muted">
                  {t(scopeDescKey(group.primary.id))}
                </p>
                <ul className="space-y-1.5">
                  {group.tools.map((tool) => (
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
                          {t(K.agent.mcp.toolsParamsLabel)}:{" "}
                          <code>{tool.keyParams.join(", ")}</code>
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </Blade>
    </div>
  );
}
