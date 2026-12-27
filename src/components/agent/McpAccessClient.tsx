"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Bot, Check, Copy, KeyRound, Plug, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shell/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Alert } from "@/components/ui/Alert";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { csrfHeaders } from "@/lib/csrf-client";
import {
  DEFAULT_MCP_SCOPES,
  MCP_SCOPE_DEFINITIONS,
  type McpScope,
  type McpTokenRecord,
} from "@/lib/mcp/scopes";
import { cn } from "@/lib/utils";

const noopSubscribe = () => () => {};
const getOriginSnapshot = () => window.location.origin;
const getOriginServerSnapshot = () => "https://vaulty.mnilay.com";

export function McpAccessClient() {
  const { toast, confirmAction } = useFeedback();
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
      toast("Copied to clipboard.", "success");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast("Could not copy to clipboard.", "error");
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
        throw new Error(data.error || "Failed to generate MCP token.");
      }
      setRevealedToken(data.token as string);
      setTokens((prev) => [data.record as McpTokenRecord, ...prev]);
      setName("");
      toast("MCP token generated. Copy it now — it will not be shown again.", "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate MCP token.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (token: McpTokenRecord) => {
    const ok = await confirmAction({
      title: `Revoke "${token.name}"?`,
      description:
        "Any external AI agent using this Bearer token will immediately receive 401 Unauthorized.",
      confirmLabel: "Revoke token",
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
        throw new Error(data.error || "Failed to revoke token.");
      }
      setTokens((prev) =>
        prev.map((t) => (t.id === token.id ? { ...t, revokedAt: new Date().toISOString() } : t)),
      );
      toast(`Revoked token "${token.name}".`, "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not revoke token.", "error");
    } finally {
      setRevokingId(null);
    }
  };

  const mcpEndpoint = `${origin}/api/mcp`;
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
        title="MCP Access"
        subtitle="Generate scoped Bearer tokens so external AI agents (Claude, Cursor, Antigravity) can query your Vaulty data over Streamable HTTP MCP"
        icon={<Plug className="h-5 w-5" strokeWidth={1.5} />}
        actions={
          <Link
            href="/agent"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-primary shadow-2xs transition-colors hover:border-brand/40 hover:text-brand"
          >
            <Bot className="h-3.5 w-3.5 text-brand" />
            Vaulty Agent
          </Link>
        }
      />

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)}>
          <span>{error}</span>
        </Alert>
      )}

      {revealedToken && (
        <Alert variant="success" onDismiss={() => setRevealedToken(null)}>
          <div className="space-y-2">
            <p className="font-semibold">
              New MCP token created — copy it now. For security, it will never be displayed again.
            </p>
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
                Copy token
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
                Generate Scoped MCP Token
              </h2>
              <p className="text-xs text-text-muted">
                Least-privilege tokens hashed with SHA-256 and rate-limited at 60 req/min.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Client / Agent Name
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Claude Desktop, Cursor, Personal Agent"
                  maxLength={80}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Expiration
                </label>
                <Select value={expiresInDays} onChange={(e) => setExpiresInDays(e.target.value)}>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days (Recommended)</option>
                  <option value="365">1 year</option>
                  <option value="never">No expiration</option>
                </Select>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-text-secondary">
                  Allowed Module Scopes ({selectedScopes.length} selected)
                </label>
                <button
                  type="button"
                  onClick={() => setSelectedScopes(DEFAULT_MCP_SCOPES)}
                  className="text-[11px] font-medium text-brand hover:underline"
                >
                  Reset to safe defaults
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
                          <span>{scope.label}</span>
                          {scope.category === "write" && <Badge variant="warning">Write</Badge>}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-text-muted">
                          {scope.description}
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
                {creating ? "Generating..." : "Generate MCP Token"}
              </Button>
            </div>
          </form>
        </Card>

        {/* Right: Configuration & Security */}
        <div className="space-y-4 lg:col-span-5">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-text-primary">
                MCP Client Configuration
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
                Copy JSON
              </Button>
            </div>
            <p className="mb-2.5 text-xs text-text-muted">
              Endpoint:{" "}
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
                <h3 className="font-semibold text-text-primary">
                  Security &amp; Zero-Knowledge Guarantees
                </h3>
                <ul className="space-y-1 text-text-secondary">
                  <li>
                    • <strong>Zero-Knowledge Vault Excluded:</strong> Passwords, banking PINs, and
                    2FA TOTP seeds are never exposed over MCP regardless of token scopes.
                  </li>
                  <li>
                    • <strong>Hashed Storage:</strong> Only SHA-256 hashes are saved in PostgreSQL.
                  </li>
                  <li>
                    • <strong>Audit &amp; Approvals:</strong> Every external MCP tool call is
                    logged, and write proposals appear in Vaulty Agent for approval.
                  </li>
                </ul>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Issued Tokens List */}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-border-subtle px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-text-primary">
            Issued MCP Tokens ({tokens.length})
          </h2>
        </div>

        {loading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner className="h-5 w-5 text-brand" />
          </div>
        ) : tokens.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-text-muted">
            No MCP tokens generated yet. Create one above to connect an external AI agent.
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {tokens.map((t) => {
              const isRevoked = Boolean(t.revokedAt);
              const isExpired = Boolean(t.expiresAt && new Date(t.expiresAt).getTime() <= nowMs);
              return (
                <div
                  key={t.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-text-primary">
                        {t.name}
                      </span>
                      <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-text-secondary">
                        {t.tokenPrefix}••••
                      </code>
                      {isRevoked ? (
                        <Badge variant="danger">Revoked</Badge>
                      ) : isExpired ? (
                        <Badge variant="warning">Expired</Badge>
                      ) : (
                        <Badge variant="success">Active</Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {(Array.isArray(t.scopes) ? t.scopes : []).map((s) => (
                        <span
                          key={s}
                          className="rounded border border-border-subtle bg-surface-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-text-secondary"
                        >
                          {s}
                        </span>
                      ))}
                    </div>

                    <p className="text-[11px] text-text-muted">
                      Created {new Date(t.createdAt).toLocaleDateString()}
                      {t.expiresAt
                        ? ` · Expires ${new Date(t.expiresAt).toLocaleDateString()}`
                        : " · No expiration"}
                      {t.lastUsedAt
                        ? ` · Last used ${new Date(t.lastUsedAt).toLocaleString()}`
                        : " · Never used"}
                    </p>
                  </div>

                  {!isRevoked && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={revokingId === t.id}
                      onClick={() => void handleRevoke(t)}
                      className="shrink-0 text-danger hover:bg-danger-subtle"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {revokingId === t.id ? "Revoking..." : "Revoke"}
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
