# Vaulty — System & Runtime Architecture

Vaulty is a **Next.js `16.5.3` (App Router, Turbopack) + React `19.3.1` + PostgreSQL (`Prisma 6.3`)** monolith deployed to Vercel with optional standalone Node/TSX workers for continuous background processing.

---

## 1. High-Level Topology

```text
Browser / PWA Client (React 19.3.1, Web Crypto AES-256-GCM, WebAuthn, Camera Scanner, Service Worker)
   │  HTTPS + Auth.js JWT cookie + HMAC `csrf-token` cookie & `x-csrf-token` header
   ▼
src/proxy.ts (Next.js 16 Middleware Gate)
   ├─ Public routes: /, /demo/*, /auth/*, /share/*, /offline, /sw.js, /api/auth/*, /api/cron/*, /api/webhooks/*, /api/mcp (Bearer token), /api/integrations/google-drive/webhook, /api/share/*, /api/passwords/recovery/{verify,rekey}, dev-only /api/dev-login
   ├─ Validates sessionVersion against User.sessionVersion (cached 1s per instance in session-validation.ts)
   └─ Issues / refreshes HMAC-SHA256 `csrf-token` cookie (1h TTL)
   │
   ▼
Next.js App Router (src/app/(app)/* & src/app/api/*)
   ├─ PostgreSQL / Neon (Prisma ORM: 47 models, 25 enums, atomic SecurityRateLimit, AiJob queue, AgentRun/AgentAction/AgentMemory)
   ├─ Vaulty Autonomous Agent (src/lib/agent/ -> plan-first ReAct tool loop with memory, run metrics & self-critique, hybrid DocumentEmbedding search, Zero-Knowledge boundary)
   ├─ Storage Provider (src/lib/storage/drive-provider.ts -> Google Drive REST v3 + watch webhooks)
   ├─ Gemini AI Pool (src/lib/gemini.ts -> GEMINI_API_KEY_1..3 rotation + 30s 429 cooldown + fallback model)
   ├─ Email Sync & Forwarding (Gmail API + Microsoft Graph Outlook + Resend SVIX inbound webhook)
   ├─ Broker Sync (Zerodha Kite Connect & Upstox v2 API + optional proxy + historical FY chunking)
   └─ Transactional Email & Push (Resend + web-push VAPID)
```

---

## 2. Request Gate & Authentication (`src/proxy.ts`, `src/auth.ts`)

1. **`src/proxy.ts`**:
   - Matcher excludes `_next/static`, `_next/image`, `_vercel`, and static asset extensions.
   - Public routes bypass auth, except `sessionVersion` checks run on every authenticated request; invalidated sessions return `401` JSON on `/api/*` and redirect to `/auth/signin?error=session_invalidated` on pages.
   - Signed-in visitors hitting `/` or `/auth/signin` redirect to `/dashboard`.
   - Every response receives a valid HMAC-SHA256 `csrf-token` cookie if missing or expired.
2. **`src/auth.ts` (Auth.js v5 beta)**:
   - **Providers:** `GoogleProvider` (requests `openid profile email`, `drive.file`, and `drive.readonly` with `access_type: "offline"` + `prompt: "consent"`) and `ResendProvider` (magic-link emails via `RESEND_API_KEY`).
   - **`resilientAdapter`:** Wraps `@auth/prisma-adapter` and catches `P2025` race conditions during parallel verification token consumption.
   - **JWT Strategy + Global Session Revocation:** Stores `id` and `sessionVersion` in JWT. `getUserSessionVersion` verifies against DB (with 1-second per-instance TTL cache in `src/lib/session-validation.ts`). Calling `POST /api/user/sessions/revoke` invokes `invalidateUserSessions()` to increment `User.sessionVersion` and clear the local cache immediately.
   - **Auto-Provisioning Hooks:** `events.createUser` initializes an empty `PasswordVault` (`isConfigured: false`). Signing in with Google automatically calls `setupGoogleDriveConnection()` when a `refresh_token` is supplied and no connection exists yet.
   - **Local Dev Bypass:** `GET /api/dev-login` mints a valid `authjs.session-token` JWT cookie _only_ when `NODE_ENV === "development"`.

---

## 3. Google Drive Storage Layer (`src/lib/storage/`, `src/lib/google-drive/`)

- **Provider Abstraction:** `StorageProvider` (`src/lib/storage/provider.ts`) instantiated through `getProviderForUser()` / `getProviderForDocument()` (`src/lib/storage/factory.ts`).
- **Managed Drive Folder Structure:** `GoogleDriveStorageProvider.ensureVaultyFolders()` creates and tracks IDs in `StorageConnection` for:
  - `rootFolderId` (`Vaulty/`)
  - `docsFolderId` (`Vaulty/Documents/`) — mirrors nested Vaulty `Folder` hierarchies (`createFolderPath`)
  - `textFolderId` (`Vaulty/Extracted Text/`)
  - `summaryFolderId` (`Vaulty/AI Summaries/`)
  - `interpretationFolderId` (`Vaulty/AI Interpretations/`)
- **Sync & Webhooks:**
  - Incremental polling via Drive `changes.list` using stored `pageToken` (`/api/integrations/google-drive/sync`) detects renames, moves, and external deletions (`DocumentStorageStatus.DELETED_EXTERNALLY`).
  - Push change channel notifications arrive at `/api/integrations/google-drive/webhook` validated against `GOOGLE_DRIVE_WEBHOOK_SECRET` (min 32 chars).
  - Client apps poll/inspect live connection status via `useGoogleDriveStatus()`.

---

## 4. Document Scanner & PDF Pipeline (`src/lib/scanner/`, `src/components/my-vault/documents/CameraScanModal.tsx`)

- **Camera Capture & Upload Flow:** Live WebRTC viewfinder (`CameraScanModal`, dynamically imported in `AppShell.tsx` with `ssr: false`) or gallery upload -> interactive 4-corner quadrilateral adjustment.
- **Projective Perspective Correction (`src/lib/scanner/perspective.ts`):** Heckbert $3 \times 3$ projective matrix warp + rotation + `color` / `document` (B&W adaptive threshold contrast) / `grayscale` filter enhancement + resolution capping (`maxDimension = 2048`).
- **Multi-Page Stitching & Append (`src/lib/scanner/pdf-stitcher.ts`):** `pdf-lib` builds single compressed PDFs from multiple JPEG/PNG scans (`createPdfFromImages`) or appends new scanned pages / PDFs onto an existing Drive-backed PDF (`appendPagesToPdf` via `/api/documents/[id]/append-page`), keeping pooled Node `Buffer` offsets sliced cleanly (`toExactUint8Array`).

---

## 5. Asynchronous Gemini AI Pipeline (`src/lib/gemini.ts`, `src/lib/ai/`, `src/workers/ai-worker.ts`)

1. **API Key Pool & Resilience (`src/lib/gemini.ts`):**
   - Collects unique non-empty keys from `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3` (requires >= 1 key in production).
   - Tracks 30-second cooldowns (`GEMINI_COOLDOWN_MS = 30_000`) per key on HTTP `429` / `RESOURCE_EXHAUSTED`, rotating to healthy keys cleanly.
   - Primary model `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) with automatic fallback to `GEMINI_FALLBACK_MODEL` (default `gemini-3.1-flash-lite`).
2. **Durable PostgreSQL Job Queue (`AiJob` + `AiProcessing`):**
   - Uploads or batch AI triggers enqueue `AiJob` records (`QUEUED`, `maxAttempts: 5`).
   - `claimNextAiJob(workerId)` atomically locks the next available job (`status = PROCESSING`, `lockedBy`, `lockedAt`).
   - Periodic heartbeats update `lastHeartbeatAt` every `AI_PROCESSING_TIMEOUT_MS / 4` (`1_800_000 / 4 = 450s` / 7.5 min by default). Stale/crashed jobs are recovered via `recoverStaleAiJobs()`.
3. **Processing Execution (`src/lib/ai/processor.ts` & `src/lib/gemini.ts`):**
   - Downloads file from Google Drive -> runs bilingual **English + Arabic** Gemini extraction (supporting global documents as well as Emirates ID, UAE Visa, Ejari, DEWA, and RTA Mulkiya) producing:
     - `extractedText` (capped by `MAX_EXTRACTED_TEXT_LENGTH = 2MB`)
     - `summaryMarkdown`
     - `interpretationMarkdown`
     - `extractedMetadata` (JSON containing `documentType`, `expiryDate`, confidence score `0..1`, evidence snippet, and `importantDates[]`)
   - Uploads text, summary `.md`, and interpretation `.md` mirrors into Google Drive's `Vaulty/` subfolders.
   - Dates with high confidence can populate `Document.expiryDate` and create corresponding reminders.
   - Upon completion, `src/lib/ai/worker.ts` invokes `upsertDocumentEmbedding()` (`src/lib/agent/embeddings.ts`) to store a normalized vector in `DocumentEmbedding` (using Gemini `text-embedding-004` or a 128-dim lexical trigram fallback).
4. **Execution Modes:**
   - **Interactive Single-Doc Fast-Lane:** Single-document uploads (`POST /api/documents/upload`) and AI triggers (`POST /api/documents/[id]/ai`) schedule `processSingleAiJobById(job.id)` via Next.js `after()` when Gemini API keys are configured so extraction completes immediately without waiting on the 3-minute cron.
   - **Serverless Cron:** GitHub Actions `.github/workflows/ai-worker-cron.yml` triggers `GET /api/cron/ai-worker` every 3 minutes with Bearer `CRON_SECRET`.
   - **Standalone Daemon:** `yarn ai:worker` (`src/workers/ai-worker.ts`) polls continuously (`AI_WORKER_CONCURRENCY = 2`, `AI_MIN_REQUEST_GAP_MS = 60_000`, `AI_WORKER_POLL_INTERVAL_MS = 5_000`, `AI_WORKER_BATCH_SIZE = 2`, `AI_WORKER_BATCH_INTERVAL_MS = 180_000`) with graceful `SIGINT`/`SIGTERM` shutdown.

### 5.1 Autonomous Life-Ops AI Agent (`src/lib/agent/`, `/api/chat`, `/api/agent/*`)

- **Plan-First Multi-Tool ReAct Loop (`src/lib/agent/runner.ts`, `src/lib/agent/tools.ts`):** Executes up to 4 Gemini function-calling rounds across Documents (`hybridSearchDocuments`), Wealth (`calculateWealthSummary`, transactions, broker holdings), Reminders, Notes, Email Sync imports, and Family sharing status. For multi-step requests the model first calls the `submit_plan` control tool, which persists a numbered plan to `AgentRun.planJson`/`planSummary` and streams a `plan` SSE event rendered as `AgentPlanCard` in chat and the missions page. Streams live `run_started`, `plan`, `step`, `action`, `sources`, `token`, and `done` SSE events (`POST /api/chat` with `stream: true`) or falls back deterministically when Gemini API keys are absent.
- **Durable Long-Term Memory (`AgentMemory`):** `remember_fact` writes user-scoped durable facts/preferences (kind + content, capped at 300 per user with oldest-first eviction, deduplicated); `recall_memories` is a read tool; the latest 25 memories are injected into the system prompt as untrusted context. Secrets are excluded by prompt rule. Memory tools are agent-internal and are **not** exposed through the external MCP server.
- **Self-Critique Verification Pass:** After the model drafts a response (>200 chars), a second Gemini call (`critiqueAgentDraft`) fact-checks dates, amounts, currencies, and document names against collected tool outputs and returns a corrected draft or `VERIFIED`; any failure keeps the original draft (fail-safe). Skipped for deterministic fallback output.
- **Language Matching:** Arabic-script detection on the user message injects an explicit "respond entirely in Arabic" directive; otherwise the agent responds in English.
- **Run Metrics (`AgentRun.metricsJson`):** Every run records tools used, read/write step counts, actions proposed/executed, documents referenced, memories recalled, whether a plan was submitted, and `durationMs`; serialized into chat history/messages and rendered as `AgentRunMetricsBar` ("Run impact" chips) plus Recent Runs on `/ai-assistant/agent`.
- **Zero-Knowledge Boundary:** `PasswordVault`, `AppCredential`, and `BankCredential` are never exposed to any AI tool.
- **Confirm-to-Execute Guardrail (`AgentRun`, `AgentAction`):** Write tools (`create_reminder`, `create_note_checklist`, `create_note`, `log_transaction`, `snooze_reminder`, `tag_document`, `categorize_transaction`, `approve_email_import`) stage `PENDING_APPROVAL` action cards approved/dismissed via `POST /api/agent/actions/[id]` (with optional `User.agentAutoApproveLowRisk` toggle for `LOW`-risk tools only; `log_transaction` is `MEDIUM` risk and always requires approval; `MEDIUM`/`HIGH` tools never auto-run).
- **Proactive Life-Ops Missions (`src/lib/agent/missions.ts`):** Powers 8 one-click missions (`life_admin_audit`, `cashflow_guardian`, `renewal_orchestrator`, `subscription_detective`, `uae_relocation_compliance`, `tax_readiness_pack`, `family_emergency_readiness`, `investment_portfolio_pulse`) with curated `MISSION_PLAN_STEPS` fallback plans, plus a daily automated briefing via `.github/workflows/agent-briefing-cron.yml` -> `GET /api/cron/agent-briefing`, which rotates through all 8 missions by day-of-year and sends in-app notifications including run metrics.

---

## 6. Wealth, Statement Parsing & Broker Engine (`src/lib/wealth*`, `src/lib/broker/`, `src/lib/statement-parser.ts`)

- **Financial vs. Physical Asset Engine (`src/lib/wealth.ts`):**
  - 20 `WealthAccountType` variants split into **14 financial/liability types** (e.g. `SAVINGS_ACCOUNT`, `CURRENT_ACCOUNT`, `CREDIT_CARD`, `MUTUAL_FUND`, `STOCK_PORTFOLIO`, `LOAN`, `PPF`, `PF`, `FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `GIFT_CARD`, `VOUCHER`, `CASH`, `OTHER`) and **6 fixed/physical asset types** (`REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`).
  - `calculateWealthSummary(accounts)` strictly separates currency buckets and keeps physical asset estimated valuations (`totalPhysicalAssets`, `physicalAssetCount`, `physicalAssetByType`) completely separate from exact liquid financial `totalAssets`, `totalLiabilities`, `netWorth`, and breakdown donuts.
- **Chronological Balance Recalculation (`src/lib/wealth-balance.ts`):** Edits, deletes, statement imports, and account merges compute base opening balance and re-derive every transaction's `balanceAfter` chronologically, persisting changed rows in 500-row `UPDATE ... FROM UNNEST` batches inside `prisma.$transaction`.
- **Statement Import Pipeline:** Uploads CSV, XLSX (`xlsx`), plain text, or PDF (`pdfjs-dist`). Password-protected PDFs are unlocked strictly in-process using user `PdfPasswordSettings` templates (`generatePdfPasswordCandidates`) or user-provided passwords, parsed deterministically or via Gemini fallback (`parseTextStatementWithAiFallback`), deduplicated (`removeDuplicateTransactions`), and imported cleanly.
- **Zerodha & Upstox Broker Sync (`src/lib/broker/`):**
  - Supports **Zerodha Kite Connect** (`OAUTH_DAILY`, daily flush at 06:00–07:30 AM IST) and **Upstox** (`OAUTH_DAILY` expiring 03:30 AM IST / 22:00 UTC, plus long-lived `ANALYTICS_TOKEN` supporting optional static-IP proxy via `BROKER_HTTP_PROXY_URL` and `node:undici` `ProxyAgent`).
  - All API base URLs come strictly from server env (`src/lib/broker/config.ts`) to prevent SSRF.
  - Upstox historical trades (`/v2/charges/historical-trades`) automatically split requested ranges by Indian Financial Year (Apr 1 – Mar 31) capped at 3 FYs (`splitRangeIntoIndianFinancialYears`).
  - Equity & Mutual Fund holdings upsert cleanly into `BrokerHolding`; trades insert idempotently via `@@unique([accountId, externalTradeId])` + fuzzy deduplication, updating linked stock/MF `WealthAccount.currentBalance` when no multiple connections share the same target account.
  - Cron `.github/workflows/broker-sync-cron.yml` triggers `/api/cron/broker-sync` twice Mon–Fri / morning Sat (IST) to sync portfolios and send reconnect notifications on expired daily tokens.

---

## 7. Multi-Source Email Auto-Sync (`src/lib/sync/`, `src/lib/gmail/`, `src/lib/outlook/`, `src/workers/email-worker.ts`)

Three ingestion channels converge into a unified multi-module AI classification and deduplication pipeline:

1. **Gmail OAuth (`gmail.readonly`):** Cursor/history-tracked incremental & lookback syncing via Gmail API.
2. **Outlook Microsoft Graph (`Mail.Read`, `offline_access`):** Personal Microsoft account (`MICROSOFT_TENANT_ID="consumers"`) syncing via Graph v1.0.
3. **Resend Inbound Email Forwarding (`/api/webhooks/resend/inbound`):** Private address (`<slug|token>@INBOUND_EMAIL_DOMAIN`, default `inbound.example.com`), SVIX signature verified, optional sender allowlist (`User.inboundAllowedSenders`), attachment staging (`InboundEmailAttachment`).

**Processing Flow (`email-sync-engine.ts` / `inbound-email-service.ts`):**

- Emails & PDF attachments (up to 20 MB / 5 PDFs per message) are unlocked locally using `PdfPasswordSettings` and parsed for financial transactions, documents (statements/policies/invoices -> `EmailDocumentImport`), and payment/renewal reminders (`EmailReminderImport`).
- `email-sync-engine` matches target accounts (`matchFinancialAccount`), auto-discovers accounts if confident, avoids duplicates (`removeDuplicateTransactions`, `areDuplicateDocuments`, `areDuplicateReminders`), auto-imports high-confidence (`>= 0.9`) items, and stages lower-confidence items as `PENDING` for user review.
- Triggered via `.github/workflows/email-sync-cron.yml` (every 15 min) or continuous `yarn worker:email` daemon.

---

## 8. Reminders, Notifications & Web Push (`src/lib/reminder-worker.ts`, `src/lib/web-push.ts`, `public/sw.js`)

- **`/api/cron/reminders`** runs daily (`vercel.json`: `"30 3 * * *"` = 03:30 UTC / 09:00 IST).
- Evaluates:
  1. Active `Reminder` items using custom `notifyDaysBefore` arrays.
  2. Active `WealthAccount` credit card / loan `dueDate` (`paymentNotifyDaysBefore`) and maturity / gift card expiry (`expiryNotifyDaysBefore`).
  3. `Document.expiryDate` upcoming & expired alerts (`REMINDER_OFFSETS = [30, 7, 1, 0]`).
- Deduplicates deliveries using deterministic `Notification.idempotencyKey`, fans out to In-App inbox, Resend transactional HTML email, and encrypted VAPID Web Push (`PushSubscription` + `sw.js` push/click handlers).
- Supports recurring reminder rollover (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`).

---

## 9. PWA & Analytics

- **Manifest & Service Worker (`public/manifest.json`, `public/sw.js`):** Standalone installable PWA; Network-First HTML navigation falling back to `/offline`; Stale-While-Revalidate caching for icons/fonts/manifest; bypasses `/api/*`, HMR, and cross-origin URLs.
- **Analytics:** `<Analytics />` (`@vercel/analytics/next` v2.0.1) mounted in `src/app/layout.tsx`.

---

## 10. Interactive Browser Sandbox (`/demo`)

- **`DemoWorkspace` (`src/components/demo/DemoWorkspace.tsx`) & `DemoContext` (`src/components/demo/DemoContext.tsx`):** Public workspace rendering Vaulty's real `AppShell` (`Navbar`, `Sidebar`, `MobileNav`, `PageHeader`, `CommandPalette`) and module client components without authentication or backend writes.
- **Scoped API Interception (`src/lib/demo-fetch.ts`) & Seed Store (`src/lib/demo-data.ts`):** Wraps `window.fetch` while `/demo` is mounted to serve in-memory CRUD responses (search omnibox, global + UAE starter folder templates, reminders, notes, wealth accounts/analytics, streaming `/api/chat` & `/api/agent/missions`, `/api/agent/actions/[id]` execution, family sharing, and on-demand `pdf-lib` PDF synthesis for `/api/documents/[id]/file`), plus ephemeral Web Crypto AES-256-GCM encryption (`encryptDemoStoreCredentials`) so `PasswordCard` and `AuthenticatorCard` run real decryption flows locally.
