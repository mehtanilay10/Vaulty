# Vaulty — Product & Feature Specification

## Overview

Vaulty is a private **personal and household information space** paired with an **autonomous Life-Ops AI agent**. It unifies Google Drive-backed documents, a zero-knowledge credentials & 2FA vault, multi-currency wealth & physical asset ledgers, tri-mode Markdown notes, email auto-sync, recurring reminders, and granular family sharing.

A browser-only interactive sandbox is available at `/demo` (no sign-in required), rendered through the real `AppShell` and module clients using Global + UAE sample records (`src/lib/demo-data.ts`, `src/lib/demo-fetch.ts`).

---

## Navigation & App Surfaces

Authenticated routes live under `src/app/(app)/` (all guarded by `src/proxy.ts` and registered in `src/components/shell/PageHeader.tsx` & `CommandPalette.tsx`):

| Area                     | Routes                                                                                                                                                                                                                             | Client / Surface                                                                                                                                                                                                                  |
| :----------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**            | `/dashboard`                                                                                                                                                                                                                       | `DashboardOverviewClient`, `LifeAdminChecklist` (5-step readiness score)                                                                                                                                                          |
| **AI Assistant**         | `/ai-assistant/agent`, `/ai-assistant/chat`                                                                                                                                                                                        | `AgentClient` (missions + action cards), `ChatClient` (SSE streaming)                                                                                                                                                             |
| **Documents & Folders**  | `/my-vault/documents`, `/my-vault/documents/[id]`, `/my-vault/folders`, `/my-vault/folders/[id]`                                                                                                                                   | `DocumentsOverviewClient`, `DocumentsClient`, `DocumentDetailClient`, `DocumentQA`, `FoldersClient`, `FolderDetailClient`, `CameraScanModal`, `UploadModal`, `ShareModal`                                                         |
| **Wealth**               | `/my-vault/wealth` (`?view=overview\|accounts\|assets`), `/my-vault/wealth/transactions`, `/my-vault/wealth/brokers`, `/my-vault/wealth/statements/import`, `/my-vault/wealth/accounts/[accountId]`                                | `WealthClient`, `AccountList`, `AssetList`, `TransactionList`, `BrokersClient`, `BrokerIntegrationPanel`, `StatementImportClient`, `AccountDetailClient`, `MergeAccountModal` (`/accounts` and `/assets` redirect to `?view=...`) |
| **Credentials**          | `/my-vault/credentials`, `/my-vault/credentials/apps`, `/my-vault/credentials/bank`                                                                                                                                                | `PasswordsClient`, `PasswordCard`, `AuthenticatorCard` (TOTP), `QRScannerModal`, `VaultSetupModal`, `RecoverySetupModal`                                                                                                          |
| **Notes**                | `/my-vault/notes`                                                                                                                                                                                                                  | `NotesClient`, `NoteEditor` (TipTap rich text, raw Markdown, GFM preview)                                                                                                                                                         |
| **Planning & Sharing**   | `/planning-sharing/reminders`, `/planning-sharing/reminders/calendar`, `/planning-sharing/family`, `/planning-sharing/family/[ownerId]/{documents,notes,reminders,wealth}`, `/planning-sharing/shared`, `/planning-sharing/accept` | `RemindersClient`, `ReminderCalendarClient`, `FamilyClient`, `FamilyAcceptClient`, `FamilyCredentialsClient`, `SharedClient`, `ShareClient`                                                                                       |
| **Connections & System** | `/connections/email-sync`, `/connections/mcp`, `/notifications`, `/search`, `/settings`                                                                                                                                            | `EmailSyncClient`, `McpAccessClient`, `NotificationsClient`, `SearchClient`, `SettingsClient`, `MasterPasswordManager`, `PdfPasswordSettings`                                                                                     |
| **Public & Auth**        | `/`, `/demo`, `/onboarding`, `/share/[token]`, `/auth/{signin,signout,verify-request,reset-password}`, `/offline`                                                                                                                  | `ScrollStage` 3D tour, `DemoWorkspace`, `OnboardingWizard`, public share viewer, Auth.js pages, PWA offline fallback                                                                                                              |

---

## Module Business Rules

### 1. Autonomous Vaulty Agent & Missions (`src/lib/agent/`)

- **Tool Catalog (`src/lib/agent/tools.ts`):**
  - _Read & Recall:_ `search_documents`, `get_expiring_items`, `get_wealth_summary`, `query_transactions`, `get_broker_holdings`, `list_reminders`, `search_notes`, `get_pending_email_imports`, `get_family_sharing_status`, `recall_memories`.
  - _Planning & Memory:_ `submit_plan` (publishes numbered execution plan), `remember_fact` (persists durable user facts/preferences in `AgentMemory`).
  - _Write / Propose (Confirm-to-Execute):_ `create_note`, `log_transaction`, `create_reminder`, `create_note_checklist`, `snooze_reminder`, `tag_document`, `categorize_transaction`, `approve_email_import`.
- **Confirm-to-Execute vs. Low-Risk Auto-Run:** Actions are persisted in `AgentAction` with `risk` (`LOW`, `MEDIUM`, `HIGH`) and `status`. Users can toggle low-risk auto-run via `Switch` or approve/reject individual `AgentActionCards`.
- **Run Telemetry & Self-Critique:** `AgentRun` records `planJson`, `metricsJson` (tool calls, actions proposed/executed, documents referenced, memories used), and self-verifies drafts against tool outputs before streaming.
- **8 Proactive Life-Ops Missions (`src/lib/agent/missions.ts`):**
  1. 30-Day Life-Admin Audit
  2. Bill & Cashflow Guardian
  3. Document Renewal Orchestrator
  4. Subscription & Spend Detective
  5. UAE & Visa Compliance Check
  6. Tax & Audit Readiness Pack
  7. Family Emergency Readiness
  8. Investment & Broker Pulse
     Scheduled daily rotation runs via `GET /api/cron/agent-briefing`.
- **Zero-Knowledge Boundary:** `PasswordVault`, `AppCredential`, and `BankCredential` are strictly excluded from all AI tool declarations, prompts, and embeddings.

### 2. Documents, Folders & Camera Scanner

- **Managed Google Drive Hierarchy:** Files live under `Vaulty/` (`Documents/`, `Extracted Text/`, `AI Summaries/`, `AI Interpretations/`), synced incrementally via `changes.list` and `/api/integrations/google-drive/webhook`.
- **Starter Folder Packs (`/api/folders/templates`):** **Global Household**, **UAE & Dubai** (`Emirates ID`, `Ejari`, `DEWA/RTA`), and **India Resident** (`Aadhaar/PAN`, `ITR/EPF`, `Property/RC`).
- **4-Corner Perspective Scanner (`src/lib/scanner/`):** Heckbert projective warp (`perspective.ts`) with `color`, B&W `document`, and `grayscale` enhancement, rotation, multi-page PDF stitching (`pdf-stitcher.ts`), and **Append Page** (`/api/documents/[id]/append-page`) to merge scans onto existing Drive PDFs.
- **Sharing & Expiry:** Direct `FolderShare` (`READ_ONLY`, inherited recursively), `/api/documents/expiring` triage, and tokenized `ShareLink`s (`/share/[token]`) with optional bcrypt password, expiry timestamp, and `maxViews`.

### 3. Wealth Ledger, Physical Assets & Brokers (`src/lib/wealth.ts`, `src/lib/broker/`)

- **Financial Accounts vs. Physical Assets:**
  - _14 Financial/Liability Types (`WEALTH_ACCOUNT_TYPES` minus `PHYSICAL_ASSET_TYPES`):_ `SAVINGS_ACCOUNT`, `CURRENT_ACCOUNT`, `CREDIT_CARD`, `MUTUAL_FUND`, `STOCK_PORTFOLIO`, `LOAN`, `PPF`, `PF`, `FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `GIFT_CARD`, `VOUCHER` (normalized to `GIFT_CARD`), `CASH`, `OTHER`.
  - _6 Physical Asset Types (`PHYSICAL_ASSET_TYPES`):_ `REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`. Excluded from `totalAssets` / `netWorth` in `calculateWealthSummary()` so estimated valuations never distort liquid/financial totals.
- **Liabilities & Balance Math (`getBalanceDelta`):** `CREDIT_CARD` and `LOAN` are `LIABILITY_ACCOUNT_TYPES`; `ADJUSTMENT` transactions preserve signed amounts, while all other types apply directional deltas based on asset vs. liability.
- **Status & Currency Rules:** Overview aggregates `ACTIVE` accounts only (`INACTIVE`, `CLOSED`, `FROZEN` collapse into an accordion on Accounts/Assets tabs). Multi-currency balances (`INR`, `USD`, `AED`, `EUR`, `GBP`, `SGD`, etc.) are grouped strictly per ISO currency code.
- **Brokers & Statements:** Zerodha Kite & Upstox (`OAuth` or Upstox Analytics Token, optional `BROKER_HTTP_PROXY_URL`) sync `BrokerHolding`s and trades (Indian FY chunking for Upstox, `externalTradeId` deduplication, CSV backfill). Statement import parses CSV, XLSX, text, and password-protected PDFs unlocked strictly in-process via `PdfPasswordSettings`.

### 4. Credentials, Notes, Email Sync, Reminders & Family

- **Credentials:** Client-encrypted `AppCredential` & `BankCredential` (netbanking, ATM PIN, UPI PIN, mobile/transaction PINs) + RFC 6238 TOTP (`otpauth://` QR scan, 30s countdown) + App Lock (5-min inactivity, 4-digit PIN / Passkey) + 64-char offline recovery key.
- **Notes:** Tri-mode `NotePage` (TipTap rich text, raw Markdown, GFM preview with Mermaid diagrams, tables, checklists, clipboard image paste `/api/notes/[id]/images`, colors, pinning, archiving).
- **Email Auto-Sync & Inbound:** Gmail OAuth, Outlook Graph OAuth, and Resend inbound forwarding (`INBOUND_EMAIL_DOMAIN`) classify `EmailTransactionImport`, `EmailDocumentImport`, and `EmailReminderImport`.
- **Reminders & Family:** `REMINDER_OFFSETS` `[30, 7, 1, 0]` days via In-App `Notification`, Resend email, and VAPID Web Push. Family sharing (`FamilyMembership`) grants independent read-only access per module (`documents`, `wealth`, `credentials`, `reminders`, `notes`) with RSA-OAEP wrapped credential keys (`FamilyCredentialKey`).
