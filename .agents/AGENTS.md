# Vaulty — AI Agent & Engineering Entry Point

> **Truth Contract:** All documentation under `.agents/` and `README.md` is generated directly from checked-in code (`src/`, `prisma/`, `public/`, `scripts/`, `package.json`, `next.config.ts`, `vercel.json`, `.github/`). Whenever you change behavior, routes, schemas, security bounds, or environment variables, inspect the code first and update the matching docs.

---

## Mission

Vaulty is a private **personal and family information space** combining:

- **Vaulty Autonomous Life-Ops AI Agent & Command Center** (plan-first Gemini function calling across Documents, Wealth, Reminders, Notes, and Email Sync; explicit `submit_plan` reasoning steps, durable cross-session `AgentMemory` (`remember_fact`/`recall_memories`), per-run impact `metricsJson`, self-critique draft verification, user-language matching, real-time SSE streaming; 8 proactive Life-Ops missions with daily rotation; Confirm-to-Execute human-in-the-loop actions with low-risk auto-run Switch; strict Zero-Knowledge boundary keeping credentials unreachable by AI)
- **Google Drive-backed Documents & Multi-Page Scanner** (nested folders, Global + UAE + India Life-Admin starter packs, 4-corner perspective cropping, PDF stitching & append-page, expiring tracking, public tokenized/password shares)
- **Bilingual Gemini Document Understanding & Hybrid Search** (durable DB job queue `AiJob`, 3-key rotation with 30s rate-limit cooldown, English + Arabic OCR text, Markdown summary & plain-language interpretation, confidence-scored date extraction, `DocumentEmbedding` cosine + keyword hybrid search)
- **Zero-Knowledge Credentials & 2FA Authenticator Vault** (client-side AES-256-GCM envelope encryption + 600,000-iteration PBKDF2 KEK, TOTP live codes with QR camera/image scan, offline recovery key & security questions, RSA-OAEP wrapped family key sharing, cross-device App Lock PIN/Passkey)
- **Multi-Currency Wealth Ledger, Physical Assets, Brokers & Statement Imports** (20 account/asset types with strict separation between exact financial accounts and estimated fixed/physical assets, Zerodha & Upstox holdings/trade sync, CSV/XLSX/text/encrypted-PDF statement importer, account merge & bulk delete)
- **Tri-Mode Markdown Notes** (Rich Text TipTap editor, raw Markdown source, GFM Preview, nested task checklists, tables, image paste/upload, pinning & archiving)
- **Multi-Source Email Auto-Sync & Inbound Forwarding** (Gmail OAuth, Outlook Graph OAuth, Resend SVIX inbound webhook forwarding, multi-module AI classification for transactions/documents/reminders, local password-protected PDF unlocking)
- **Recurring Reminders, Inbox & Multi-Channel Alerts** (in-app inbox, Resend email digests, Web Push VAPID notifications, calendar view, automatic credit-card/loan/document expiry reminders)
- **Granular Family Sharing** (email invitations + per-module read-only flags across Documents, Wealth, Credentials, Reminders, and Notes)

---

## Documentation Index

| Document                                                         | Scope                                                                                                                 |
| :--------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| [**`.agents/AGENTS.md`**](./AGENTS.md)                           | Entry point, non-negotiable engineering rules, repository map, and safe change workflow                               |
| [**`.agents/PRODUCT.md`**](./PRODUCT.md)                         | App surfaces, navigation, feature modules, business rules, and end-to-end user workflows                              |
| [**`.agents/ARCHITECTURE.md`**](./ARCHITECTURE.md)               | Next.js 16 runtime topology, `src/proxy.ts`, Auth.js, Storage, AI workers, Email sync, Brokers, Push & PWA            |
| [**`.agents/SECURITY_AND_CRYPTO.md`**](./SECURITY_AND_CRYPTO.md) | Client-side envelope encryption, App Lock, Recovery, RSA-OAEP family keys, Server AES-256-GCM, CSRF, Rate limits      |
| [**`.agents/DATA_MODEL.md`**](./DATA_MODEL.md)                   | PostgreSQL & Prisma schema (`prisma/schema.prisma`): 47 models, 25 enums, compound indexes, 13 migrations             |
| [**`.agents/API.md`**](./API.md)                                 | Verified catalog of all 130 API route handlers (`src/app/api/`) with auth, CSRF, rate limits & validation             |
| [**`.agents/DEVELOPMENT.md`**](./DEVELOPMENT.md)                 | Environment setup, `.env` keys, Yarn 4.5.3 scripts, standalone workers, Vitest/Playwright, troubleshooting            |
| [**`.agents/CODING_CONVENTIONS.md`**](./CODING_CONVENTIONS.md)   | Server/client boundaries, transaction safety (`UNNEST`), error sanitization, Zod validation, `pdf-lib` & Buffer rules |
| [**`.agents/UI_DESIGN_SYSTEM.md`**](./UI_DESIGN_SYSTEM.md)       | Obsidian Atelier / Warm Alabaster tokens, typography, UI primitives, `<dialog>`/`Blade`, breadcrumbs & 3D showcase    |
| [**`README.md`**](../README.md)                                  | Root user/developer overview, setup guide, stack summary, and quick reference                                         |

> Note: The root [`AGENTS.md`](../AGENTS.md) file contains the Next.js 16 auto-generated framework block (`<!-- BEGIN:nextjs-agent-rules -->`). Do not remove that block; `next dev` regenerates it automatically.

---

## Non-Negotiable Engineering Rules

1. **Inspect Code Before Editing:** Always read the target App Router page, client component, API route handler, `src/lib/*` service, Prisma model, and unit tests before changing behavior.
2. **Enforce Authorization Server-Side on Every Endpoint:**
   - Documents/Folders: `checkFolderAccess` / `checkDocumentAccess` (`src/lib/authz.ts`) using recursive ancestor CTE + direct `FolderShare` + family `"documents"` check.
   - Password Vaults: `getVaultAccess` (`src/lib/vault-access.ts`) rejecting unknown permissions safely as `READ_ONLY`.
   - Family Shared Views: `checkFamilyModuleAccess` / `hasFamilyModuleAccess` (`src/lib/family-access.ts`) checking live `FamilyMembership` per-module flags (`shareDocuments`, `shareWealth`, `shareCredentials`, `shareReminders`, `shareNotes`).
   - Admin Routes (`/api/admin/*`): `isConfiguredAdmin` (`src/lib/admin-auth.ts`) failing closed when `ADMIN_EMAILS` is empty.
   - Cron Routes (`/api/cron/*`): `timingSafeEqual` Bearer check against `CRON_SECRET` (>= 32 chars).
3. **Authenticate, Validate & Protect Mutations at API Boundaries:**
   - Auth.js session check (`getCurrentUser()` in `src/auth.ts`) backed by `sessionVersion` revocation checking in `src/proxy.ts` and `jwt()` callback.
   - Cookie-authenticated mutating routes (`POST`, `PUT`, `PATCH`, `DELETE`) MUST enforce `validateCSRFRequest(req)` (`src/lib/csrf.ts`), and client code MUST attach `csrfHeaders()` (`src/lib/csrf-client.ts`).
   - Parse JSON payloads via `readJsonRecord(req)` (`src/lib/api-validation.ts`) or strict `.strict()` Zod schemas.
4. **Use PostgreSQL-Backed Atomic Rate Limiting:** Never use in-memory `Map` rate limiters. Use `consumeSecurityAttempt` / `userRateLimitResponse` (`src/lib/security-rate-limit.ts`) with presets from `RATE_LIMITS` (`src/lib/rate-limits.ts`).
5. **Prevent Interactive Prisma Transaction Timeouts (`P2028`) & $N+1$ Queries:**
   - Never run sequential per-row `await tx.*.update()` loops inside `prisma.$transaction(...)`. Batch updates with `updateMany` or `UPDATE ... FROM UNNEST(...)` (see `recalculateAccountRunningBalances` in `src/lib/wealth-balance.ts` and account merge in `src/app/api/wealth/accounts/[id]/merge/route.ts`).
   - Push authorization filters into Prisma `where` clauses instead of filtering large result sets in JS when avoidable.
6. **Respect Crypto & Client/Server Boundaries:**
   - Never import `node:crypto` modules into client bundles (e.g. server recovery answer checks live in `src/lib/key-recovery-verify.ts`, separated from client-safe `src/lib/key-recovery.ts`).
   - Never log OAuth refresh/access tokens, master passwords, recovery keys/answers, unencrypted vault secrets, PINs, or full inbound email bodies.
   - Store third-party tokens and reusable secrets encrypted with domain-separated `AES-256-GCM` keys (Google Drive, Gmail, Outlook, Zerodha/Upstox, Web Push, PDF Password Settings, Wealth Account PINs).
7. **Schema Changes Require Ordered Migrations:** Modify `prisma/schema.prisma`, create an ordered migration under `prisma/migrations/`, and update `.agents/DATA_MODEL.md`.
8. **Enforce Strict Resource Bounds & Exact Uint8Array Slices:**
   - Respect `MAX_UPLOAD_SIZE` (default 50 MB), takeout ZIP ceilings (50 files max, 50 MB/file, 200 MB cumulative original bytes), and `MAX_PBKDF2_ITERATIONS` (`2_000_000`).
   - Slice pooled Node `Buffer`s cleanly before passing to `pdf-lib` (`toExactUint8Array` in `src/lib/scanner/pdf-stitcher.ts`).
9. **Separate Financial Accounts vs. Estimated Physical Assets:** Keep `isPhysicalAssetType()` (`REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`) out of exact financial net worth/account totals (`calculateWealthSummary` in `src/lib/wealth.ts`) and keep active accounts/assets separated above a collapsed non-active accordion (`AccountList.tsx`, `AssetList.tsx`); `/my-vault/wealth` (`WealthHubClient.tsx` / `WealthClient.tsx`) computes Overview net worth and breakdowns over ACTIVE accounts only, while the Accounts (`?view=accounts`) and Assets (`?view=assets`) tabs manage all statuses.
10. **Preserve UI Discipline & Shell Standards:**
    - Use primitives from `src/components/ui/`, native `<dialog>` in `Modal.tsx` with `closedby="any"`, focus-trapped `Blade.tsx`, semantic CSS variables from `src/app/globals.css`, and at most one primary solid CTA per visual section.
    - Every route under `src/app/(app)/` must have breadcrumb mapping in `src/components/shell/PageHeader.tsx` and a sibling `loading.tsx` skeleton.

---

## Annotated Repository Map

```text
prisma/
  schema.prisma                 # 47 Prisma models, 25 enums (PostgreSQL)
  migrations/                   # 13 ordered SQL migrations (20261121 -> 20261227)

public/
  manifest.json                 # PWA manifest (dark #0b0e14 theme, standalone mode)
  sw.js                         # Service worker (offline fallback, static SWR cache, Web Push listener)
  favicon.svg, vaulty-icon.svg, vaulty-logo.svg

scripts/
  download-emails.ts            # Local email download utility (`yarn emails:download`)
  identify-bank-senders.ts      # Sender identification utility (`yarn emails:identify-senders`)
  process-emails-local.ts       # Local batch email processor (`yarn emails:process`)
  reset-emails-and-wealth.ts    # Dev reset script for email/wealth sync (`yarn emails:reset`)
  reset-stale-ai.mjs            # Stale AI job cleanup helper

src/
  auth.ts                       # Auth.js v5 (Google OAuth + Resend magic link, resilientAdapter, JWT sessionVersion check)
  proxy.ts                      # Next.js 16 request gate: auth checks, sessionVersion check, CSRF cookie issuance
  hooks/
    useGoogleDriveStatus.ts     # Client Drive status hook
  types/
    index.ts, credentials.ts, family.ts, notes.ts, next-auth.d.ts
  workers/
    ai-worker.ts                # Standalone continuous Gemini document worker daemon (`yarn ai:worker`)
    email-worker.ts             # Standalone continuous Gmail/Outlook polling daemon (`yarn worker:email`)
  app/
    globals.css                 # Tailwind v4 @theme tokens, Obsidian Dark / Alabaster Light variables, dialog & 3D keyframes
    layout.tsx                  # Root fonts (Plus Jakarta Sans, Newsreader, JetBrains Mono), dark-first theme init, Analytics
    page.tsx                    # Public landing page with interactive 3D showcase, capability explorer, and /demo CTAs
    demo/                       # Public browser-only /demo interactive sandbox using real AppShell & module clients
    onboarding/                 # First-run setup wizard (master password vault, App Lock PIN/Passkey, Google Drive connect)
    offline/page.tsx            # PWA offline fallback route
    share/[token]/page.tsx      # Public shared document viewer (optional password + expiry + maxViews)
    auth/                       # Sign-in, Sign-out, Verify Request, Vault Master Password Reset
    contexts/UploadContext.tsx  # Shared modal/folder state for UploadModal & CameraScanModal
    (app)/                      # Authenticated workspace routes (ai-assistant/, connections/, dashboard/, my-vault/, planning-sharing/, notifications/, search/, settings/) + loading.tsx skeletons + error boundaries
    api/                        # 130 REST API, MCP, cron, webhook, OAuth callback, and admin route handlers
  components/
    ai-assistant/
      agent/                    # AgentClient, McpAccessClient, AgentActionCards (AgentStepsTrace, AgentPlanCard, AgentRunMetricsBar, AgentActionList)
      chat/                     # ChatClient (AI Chat with SSE streaming, Missions/History tabs, plan & metrics cards)
    app-lock/                   # AppLockProvider (PIN + WebAuthn Passkey wrapping) & full-screen AppLockScreen
    auth/                       # AuthShell, SignInButtons
    dashboard/                  # DashboardOverviewClient, LifeAdminChecklist (5-step household readiness card)
    demo/                       # DemoContext, DemoWorkspace (real AppShell + module client sandbox runner)
    icons/                      # VaultLogo
    landing/                    # ScrollStage (5-module 3D tour, mounted)
    my-vault/
      credentials/              # PasswordsClient, PasswordCard, AuthenticatorCard, PasswordForm, QRScannerModal, Recovery/Vault Setup
      documents/                # UploadModal, CameraScanModal, DocumentsOverviewClient, DocumentsClient, DocumentDetailClient, DocumentQA, ShareModal, Properties
      folders/                  # FoldersClient, FolderDetailClient, CreateFolderModal, FolderPropertiesModal
      notes/                    # NotesClient, NoteEditor (TipTap rich/markdown/preview), NoteMarkdown
      wealth/                   # WealthSubNav, WealthSummaryCard, WealthBreakdownChart, WealthInsights, AccountList/AssetList/WealthCollection/AccountCard, AccountFormModal, AssetFormModal, BrokerIntegrationBlade/Panel, Merge/BulkDelete/Tx
    notifications/              # NotificationsClient, PushNotificationSetup
    onboarding/                 # OnboardingWizard (first-run setup wizard)
    planning-sharing/
      family/                   # FamilyClient, FamilyCredentialsClient, FamilyAcceptClient, FamilyModulePicker/Badges, FamilyErrorBoundary
      reminders/                # RemindersClient, ReminderCalendarClient
      share/                    # ShareClient (public share link viewer UI)
      shared/                   # SharedClient (folders/documents shared with user)
    providers/                  # ThemeProvider (defaultTheme="dark"), SessionProvider, FeedbackProvider (toast & confirm)
    search/                     # SearchClient
    settings/                   # SettingsClient, MasterPasswordManager, PdfPasswordSettings
    shell/                      # AppShell, Navbar, Sidebar, MobileNav, PageHeader, CommandPalette, NotificationsBell, KeyboardShortcutsModal, OfflineBanner, AppFooter, SiteFooter
    ui/                         # 30 reusable primitives (Modal, Blade, Button, Card, CommandBar, DocumentViewer, DocumentLinkPicker, FolderTreeSelect, Skeleton, etc.)
  lib/
    agent/                      # Multi-tool Agent runner (plan -> act -> critique), 8 proactive Life-Ops missions, AgentMemory, hybrid embeddings
    mcp/                        # Streamable HTTP MCP JSON-RPC 2.0 server, scopes & SHA-256 token auth
    ai/                         # Gemini job queue, claim/heartbeat worker, processor, retry, recovery, error codes (+ ai-timeout.ts)
    broker/                     # Zerodha & Upstox clients, AES-256-GCM credential crypto, FY trade chunking, sync engine, CSV import
    gmail/ & outlook/           # Gmail & Outlook OAuth + transaction classification, deduping, account matching
    google-drive/               # Google Drive OAuth, encrypted refresh tokens
    scanner/                    # 4-corner Heckbert projective transform (`perspective.ts`), `pdf-stitcher.ts`
    storage/                    # `StorageProvider` interface, `GoogleDriveStorageProvider` & storage factory
    sync/                       # Unified `email-sync-engine.ts`, Resend inbound service & Svix verifier, multi-module AI classifier, Drive sync engine
    authz.ts, vault-access.ts, family-access.ts, family-service.ts, family-crypto.ts, family-http.ts, family-rate-limit.ts
    envelope-crypto.ts, key-wrap.ts, key-recovery.ts, key-recovery-verify.ts, server-crypto.ts, share-crypto.ts, web-crypto.ts, crypto.ts
    csrf.ts, csrf-client.ts, oauth-state.ts, security-rate-limit.ts, rate-limits.ts, admin-auth.ts, session-validation.ts
    api-response.ts, api-validation.ts, audit-log.ts, constants.ts, credentials-data.ts, cross-module-links.ts, db-error.ts
    wealth.ts, wealth-analytics.ts, wealth-balance.ts, statement-parser.ts, email-statement-attachments.ts, pdf-passwords.ts
    totp.ts, note-markdown.ts, note-summary.ts, notifications.ts, email.ts, web-push.ts, reminder-worker.ts, gemini.ts
    demo-data.ts, demo-fetch.ts, folder-templates.ts, folder-path.ts, file-validation.ts, document-delete.ts, document-visibility.ts, prisma.ts, request-cache.ts, url.ts, use-vault-auto-unlock.ts, utils.ts, view-transition.ts

e2e/ & *.test.ts                # Playwright E2E specs + 59 Vitest test suites (369 unit tests)
```

---

## Safe Change Workflow

1. **Read Target Slices First:** Inspect the page, client component, API route, `src/lib/*` service, and `prisma/schema.prisma` model before making changes.
2. **Wire Security & Validation:** On any cookie-authenticated API mutation, enforce `getCurrentUser()`, `userRateLimitResponse()`, `validateCSRFRequest()`, ownership/family access checks, and `readJsonRecord()` / Zod validation; pass `csrfHeaders()` from the client.
3. **Keep Transactions Fast & Batch Writes:** Avoid sequential database awaits inside `prisma.$transaction`; use batch updates or `UNNEST` queries.
4. **Update Sibling Route Files:** If adding a route under `src/app/(app)/`, register its breadcrumbs in `src/components/shell/PageHeader.tsx`, add it to `QUICK_NAV` in `CommandPalette.tsx` if appropriate, and create a matching `loading.tsx`.
5. **Sync Documentation:** Keep `.agents/*.md` and `README.md` accurate after code changes.
6. **Verify Before Finishing:**
   ```bash
   yarn type-check
   yarn lint
   yarn test
   yarn build
   ```
   _(Note on Windows: if a running dev/start server locks `node_modules/.prisma/client/query_engine-windows.dll.node` causing `prisma generate` to fail with `EPERM`, run `yarn cross-env NODE_OPTIONS=--max-old-space-size=4096 next build` after verifying `yarn db:generate` isn't needed for a schema change.)_
