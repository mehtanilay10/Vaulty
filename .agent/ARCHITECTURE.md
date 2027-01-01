# Vaulty — System Architecture

## Runtime Topology

Vaulty is a Next.js `16.5.3` App Router monolith (React `19.3.1`, TypeScript `5.9`, Tailwind CSS `v4`) backed by PostgreSQL (`Prisma 6.3`).

```text
Browser (React 19 + Web Crypto + PWA public/sw.js)
   │
   ├──► src/proxy.ts (Auth.js JWT + sessionVersion check, signed csrf-token cookie)
   │       ├──► App Router Pages (src/app/(app)/*, /demo, /share/[token], /auth/*)
   │       └──► REST / SSE / MCP Handlers (src/app/api/* — 130 route.ts files)
   │
   ├──► PostgreSQL (Prisma: 47 models, 25 enums, SecurityRateLimit)
   ├──► Google Drive API (Primary document binary storage + changes.list + webhook)
   ├──► Google Gemini (@google/genai: GEMINI_API_KEY_1..3 rotation, 30s cooldown)
   ├──► Gmail API / Microsoft Graph v1.0 / Resend (Email sync & Svix inbound)
   └──► Zerodha Kite / Upstox APIs (Broker holdings & trade sync)
```

---

## Subsystems

### 1. Request Gate & Auth (`src/proxy.ts`, `src/auth.ts`)

- **Providers (`src/auth.ts`):** `GoogleProvider` (requests `openid profile email` + `drive.file` + `drive.readonly` with `access_type: "offline"`, `prompt: "consent"`) and `ResendProvider` (magic links).
- **Resilient Adapter:** `resilientAdapter` wraps `PrismaAdapter(prisma)` to swallow `P2025` race conditions during `useVerificationToken` consumption.
- **User Provisioning:** `events.createUser` upserts an unconfigured `PasswordVault` (`isConfigured: false`).
- **Session Validation:** `src/proxy.ts` checks `validateSessionVersion(userId, sessionVersion)` via `src/lib/session-validation.ts` (5-minute TTL cache in `src/auth.ts` JWT callback, fail-open on transient DB errors, fail-closed on version mismatch). Unauthenticated requests receive `401` on `/api/*` or redirect to `/auth/signin?callbackUrl=...` on pages.

### 2. Storage Layer (`src/lib/storage/`, `src/lib/google-drive/`)

- `StorageProvider` interface abstracts upload, download, folder creation, and deletion; `getProviderForUser()` resolves `GoogleDriveStorageProvider`.
- Incremental sync (`src/lib/sync/`) uses Google Drive `changes.list` page tokens stored in `StorageConnection`.

### 3. AI Pipeline & Hybrid Search (`src/lib/ai/`, `src/lib/gemini.ts`, `src/lib/agent/embeddings.ts`)

- **Gemini Client (`src/lib/gemini.ts`):** Collects `GEMINI_API_KEY_1..3`, rotates keys randomly among non-cooled keys, and calls `markGeminiKeyCooldown()` (`GEMINI_COOLDOWN_MS` = 30s) on `429` / `RESOURCE_EXHAUSTED`. Uses `GEMINI_MODEL` (`gemini-3.5-flash-lite`), `GEMINI_FALLBACK_MODEL` (`gemini-3.1-flash-lite`), and `GEMINI_EMBEDDING_MODEL` (`text-embedding-004`).
- **Durable Job Queue (`AiJob`):** `src/lib/ai/worker.ts` claims jobs atomically with worker ID (`AI_WORKER_ID`) and heartbeats; triggered inline on upload, via `/api/cron/ai-worker`, or continuously via `src/workers/ai-worker.ts` (`yarn ai:worker`).
- **Hybrid Search (`DocumentEmbedding`):** Combines cosine vector similarity (`text-embedding-004`) with keyword ranking and local lexical trigram fallback when Gemini keys are unavailable.

### 4. Agent Runner & External MCP (`src/lib/agent/`, `src/lib/mcp/`)

- **Agent (`runner.ts`, `tools.ts`, `missions.ts`, `rules.ts`, `embeddings.ts`):** Streams SSE events to `/api/chat`, logs `AgentRun` & `AgentAction` records, and runs scheduled briefings (`/api/cron/agent-briefing`). Read tools cover documents (hybrid semantic+keyword), notes (lexical-semantic scoring), reminders, email imports, wealth accounts, and broker connections; write tools are approval-gated (`PENDING_APPROVAL` → `AgentAction`, LOW risk can auto-execute via `agentAutoApproveLowRisk`) and cover reminders, notes, documents, tags, transactions, email-import approvals, and wealth accounts. `AgentRule`s fire on `EMAIL_RECEIVED`, `DOCUMENT_UPLOADED`, or `SCHEDULED` (per-rule `scheduleTime`/`scheduleTimezone`/`scheduleDaysOfWeek` via `evaluateScheduledAgentRules`). Internal `remember_fact`/`recall_memories`/`forget_memory` tools manage `AgentMemory`; the prompt is injected with the user's `User.timezone` local time (`src/lib/timezone.ts`). Staged approvals emit an `AGENT_APPROVAL` notification (web push when enabled).
- **MCP Server (`src/lib/mcp/server.ts`, `tokens.ts`, `scopes.ts`, `/api/mcp`):** Streamable HTTP JSON-RPC 2.0 endpoint authenticated by SHA-256 hashed Bearer `McpToken`s with scoped permissions, expiry, and `RATE_LIMITS.mcpApi` throttling.

### 5. Email Auto-Sync, Brokers, Notifications & i18n

- **Email Sync (`src/lib/sync/`, `src/lib/gmail/`, `src/lib/outlook/`):** Polls Gmail and Outlook Graph (`OUTLOOK_GRAPH_BASE`) via `/api/cron/email-sync` or `src/workers/email-worker.ts` (`yarn worker:email`). Inbound forwarding arrives at `/api/webhooks/resend/inbound` (Svix signature + sender allowlist). Password-protected PDFs are decrypted in-process via `PdfPasswordSettings`.
- **Brokers (`src/lib/broker/`):** `sync-engine.ts` syncs Zerodha & Upstox holdings/trades; `csv-import.ts` backfills Console CSVs.
- **Notifications (`src/lib/notifications.ts`, `src/lib/web-push.ts`):** Dispatches to In-App `Notification`, Resend email, and VAPID Web Push (`public/sw.js`).
- **i18n (`src/i18n/`):** SSR cookie locale (`getRequestLocale` in `server.ts`) + client `useSyncExternalStore` (`I18nProvider.tsx`) synced across `localStorage` (`vaulty-locale`), `LOCALE_COOKIE` (`vaulty_locale`), and custom `vaulty:locale-change` events; `K` key tree derived at runtime from `en.ts`; `Intl.DateTimeFormat` / `Intl.NumberFormat` in `format.ts`.
