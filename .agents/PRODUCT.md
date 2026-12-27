# Vaulty — Product Specification & Workflows

Vaulty organizes personal and household life into **9 interconnected modules** behind a unified shell with instant global search, cross-device App Lock, and per-module family sharing.

---

## 1. Navigation & Shell Structure

### Desktop Sidebar (`src/components/shell/Sidebar.tsx`, Collapsible 240px / 72px)

- **Group 1 — Your space:**
  1. **Dashboard** (`/dashboard`) — Responsive 3-column bento overview
  2. **Documents** (`/documents`) — Overview, expiring docs, recent activity, library & folders
  3. **Wealth** (`/wealth`) — Multi-currency net worth, financial accounts, fixed/physical assets, transactions & brokers
  4. **Credentials** (`/credentials`) — Master-password zero-knowledge vault (App Passwords, 2FA Authenticator, Bank PINs)
  5. **Reminders** (`/reminders`) — Recurring tasks, dues, and calendar view
  6. **Notes** (`/notes`) — Tri-mode Markdown notebook, checklists, and embedded images
- **Group 2 — AI & sharing:** 7. **Vaulty Agent** (`/agent`) — Dedicated autonomous Life-Ops missions & approvals hub 8. **AI Chat** (`/chat`) — Conversational cross-module assistant 9. **MCP Access** (`/agent/mcp`) — Scoped Bearer token & config generator for external MCP agents 10. **Email Sync** (`/email-sync`) — Unified Gmail, Outlook & inbound forwarding inbox scanner 11. **Family** (`/family`) — Household member invitations and per-module read-only portals

### Mobile Bottom Navigation (`src/components/shell/MobileNav.tsx`)

- Primary tabs: `Home` (`/dashboard`), `Documents`, `Wealth`, `Credentials`, and `More` sheet drawer (`+ Scan Doc`, `+ App Pass`, `+ 2FA Auth`, `+ Account`, `+ Note`, `+ Reminder`, plus `Folders`, `Shared with me`, `Reminders & Dates`, `Notes & Lists`, `Family Sharing`, `Vaulty Agent`, `AI Chat`, `Email Sync`, `Notifications`, `Settings & Security`).

### Top Navbar & Global Command Palette (`Navbar.tsx`, `CommandPalette.tsx`, `PageHeader.tsx`)

- **`Ctrl + K` / `Cmd + K` Omnibox (`CommandPalette.tsx`):** Shows 10 quick pages with module-matched icons (when query is empty) and runs live debounced queries against `/api/search/omni` across Documents, Folders, Wealth accounts, Credentials, and Reminders.
- **Upload Split Button (`UploadModal` + `CameraScanModal`):** Disabled gracefully with guidance until Google Drive is connected. The chevron dropdown (`Navbar.tsx`) groups quick-create actions: _Documents_ (Upload document, Scan document), _Credentials_ (Add app login, Add bank login, Add authentication → `/credentials?tab=AUTH&action=new`), _Wealth_ (Add wealth account → `/wealth/accounts?action=new`, Add asset → `/wealth/assets?action=new`), and _Planning_ (New note, New reminder).
- **Breadcrumbs (`PageHeader.tsx`):** Every App Router route under `src/app/(app)/` maps to static or dynamic breadcrumbs and pairs with a matching `loading.tsx` skeleton.

---

## 2. Public & Authentication Surfaces

- **Landing Page (`/` — `src/app/page.tsx`):** Editorial hero showcase presenting Vaulty as a **Zero-Knowledge Autonomous Life-Ops AI Agent** with cursor-reactive 3D workspace preview (including a live `Vaulty Agent` mission preview tab), scroll-driven 5-chapter 3D scrollytelling tour (`ScrollStage`: _Documents_, _Wealth_, _Credentials_, _Reminders_, _Notes_), interactive master-detail capability explorer, security dossier, persistent `"Live demo"` / `"Try interactive demo"` CTAs linking to `/demo` (in header nav, hero, capability showcase, and footer CTA), and OAuth/email sign-in CTAs. Authenticated users are redirected automatically to `/dashboard`.
- **Interactive Sandbox (`/demo` — `src/app/demo/page.tsx`, `DemoWorkspace.tsx`, `DemoContext.tsx`):** Public, browser-only interactive workspace rendering the real `AppShell` (`Navbar`, `Sidebar`, `MobileNav`, `CommandPalette`, `PageHeader`) and production module client components (`DashboardOverviewClient`, `VaultyAgentClient`, `DocumentsOverviewClient`, `DocumentsClient`, `DocumentDetailClient`, `FoldersClient`, `FolderDetailClient`, `WealthClient`, `AccountsClient`, `AssetsClient`, `AccountDetailClient`, `PasswordsClient`, `RemindersClient`, `ReminderCalendarClient`, `NotesClient`, `ChatClient`, `FamilyClient`, plus read-only `EmailSyncClient` with actions disabled), fed by in-memory global + Dubai/UAE sample data (`UAE_Ejari_Dubai_Marina.pdf`, `Passport_Renewal_2026.pdf`, `src/lib/demo-data.ts`) and a scoped `/api/*` `fetch` interceptor supporting streaming agent missions, Confirm-to-Execute action approvals, and on-demand `pdf-lib` PDF synthesis (`src/lib/demo-fetch.ts`), instant reset, and `"Create free vault"` conversion CTA.
- **First-Run Onboarding (`/onboarding` — `src/app/onboarding/`):** Guided wizard outside the app shell (`OnboardingWizard.tsx` wrapped in `AppLockProvider`) shown until `User.onboardingCompletedAt` is set. Steps: welcome → master password vault creation (`/api/passwords/setup`, KEK kept in memory for PIN key-wrap) → App Lock setup (4–6 digit PIN via `setupPin` + `wrapCryptoKey`, or WebAuthn passkey, or skip) → finish with optional inline Google Drive connect. `(app)/layout.tsx` redirects any authenticated user with `onboardingCompletedAt = null` to `/onboarding`; `POST /api/user/onboarding` marks completion (or resets with `{ completed: false }`). The Google Drive OAuth callback returns mid-onboarding users to `/onboarding?drive_connected=true` instead of `/settings`. Wizard step persists in `sessionStorage` across the OAuth round-trip.
- **Auth Flow (`/auth/signin`, `/auth/verify-request`, `/auth/signout`, `/auth/reset-password`):** Google OAuth (Drive + profile scopes), Resend email magic links, and token-validated vault master password reset.
- **Public Share Viewer (`/share/[token]`):** Standalone viewer supporting optional share passwords, expiration dates, max view limits, and direct file streaming (`/api/share/[token]/file`).
- **Offline Fallback (`/offline`):** Served by `sw.js` when network navigation fails.

---

## 3. Authenticated Workspace Modules

### 3.1 Dashboard (`/dashboard`)

- **Life Admin Readiness (`LifeAdminChecklist.tsx`):** 5-step household onboarding checklist tracking starter folder setup (with Global, UAE, India, or All starter pack selector via `POST /api/folders/templates`), first document, credentials + recovery key, first wealth account or reminder, and emergency family contact, persisted via `/api/user/onboarding`.
- Live stats strip, recent active **financial** accounts (`!isPhysicalAssetType(type) && status === "ACTIVE"`, multi-currency aware), upcoming reminders & expiring documents, recent documents carousel, recent/pinned **Notes** widget (with checklist progress & quick `+ New note` link), and quick links into Vault modules.

### 3.2 Documents, Folders & Camera Scanner (`/documents`, `/documents/library`, `/documents/[documentId]`, `/folders`, `/folders/[folderId]`, `/shared`)

- **Upload & Multi-Page Scanner (`UploadModal`, `CameraScanModal`):**
  - Supports PDF, JPEG, PNG, WEBP up to `MAX_UPLOAD_SIZE` (default 50 MB).
  - Camera capture includes interactive **4-corner perspective cropping**, **color / B&W document / grayscale** enhancement filters, page rotation, drag-free multi-page stitching into one PDF, or **Append Page** to merge new camera scans into an existing PDF document (`POST /api/documents/[id]/append-page`).
- **Google Drive Storage & Sync:** Files mirror cleanly to `Vaulty/Documents/...` on the user's Google Drive, with on-demand Drive change sync and webhook push notifications. Deleted Drive files mark status `DELETED_EXTERNALLY`.
- **Documents Overview (`/documents`):** Stat strip plus a 2×2 bento layout covering **Expiring documents**, **Recent documents**, **My folders**, and **Shared with me**.
- **Document Detail (`/documents/[documentId]`):** Split/unified tabbed viewer with **Document status** (AI analysis status, retry/enable action, confidence-scored important dates & expiry review, and linked Wealth accounts, transactions & reminders), **Original document** (default selected tab with zoomable PDF/image `DocumentViewer`), **Summary**, **Interpretation**, and **Extracted OCR Text**, plus inline metadata & tag editing, `ShareModal` (public token links + folder shares), downloadable Drive link, and embedded **`DocumentQA`** agent blade (`Ask AI`, rendering `AgentStepsTrace` tool steps & Confirm-to-Execute `AgentActionList` cards).
- **Starter Packs (`FoldersClient.tsx`):** Curated **Global Household**, **UAE & Dubai** (`Emirates ID`, `Ejari`, `DEWA/RTA`), **India Resident** (`Aadhaar/PAN`, `ITR/EPF`, `Property/RC`), and **All Packs** folder selectors available both on initial setup and via the `/folders` CommandBar.
- **Bulk Actions & Expiring View:** Bulk delete/tag/move (`/api/documents/bulk`), batch AI trigger (`/api/documents/ai/batch`), and expiring document triage.

### 3.3 Wealth Ledger, Physical Assets, Brokers & Statements (`/wealth`, `/wealth/accounts`, `/wealth/assets`, `/wealth/accounts/[accountId]`, `/wealth/brokers`, `/wealth/transactions`, `/wealth/statements/import`)

- **3-Way Separation of Accounts, Liabilities & Fixed/Physical Assets:**
  - **Accounts (12 types):** `SAVINGS_ACCOUNT`, `CURRENT_ACCOUNT`, `MUTUAL_FUND`, `STOCK_PORTFOLIO`, `PPF`, `PF`, `GIFT_CARD`, `VOUCHER`, `FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `CASH`, `OTHER`. Managed via `AccountFormModal`.
  - **Liabilities (2 types):** `CREDIT_CARD`, `LOAN`. Managed via `AccountFormModal` and surfaced separately from asset accounts.
  - **Fixed & Physical Assets (6 types):** `REAL_ESTATE` (Real Estate / Home), `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`. Managed via dedicated `AssetFormModal` on `/wealth/assets`.
  - **3 Dedicated Pages (`WealthSubNav`):**
    1. **Wealth Overview (`/wealth`):** `WealthSummaryCard` asymmetric Balance Sheet Hero, `WealthBreakdownChart` + tabbed `WealthInsights`, and 3 active-only snapshot sections (**Accounts**, **Liabilities**, **Assets**).
    2. **Accounts (`/wealth/accounts`):** `All`, `Accounts`, and `Liabilities` scope tabs, type chips, status filter, category grouping, Grid/List toggle, Merge, and Bulk Delete.
    3. **Assets (`/wealth/assets`):** Dedicated Fixed & Physical Assets page with Estimated asset valuation hero (`Approximate` badge + type breakdown), search, type chips, category grouping, Grid/List toggle, and Bulk Delete.
- **Active-First Listing & Non-Active Accordion (`WealthCollection.tsx`, `AccountList.tsx`, `AssetList.tsx`):**
  - `ACTIVE` accounts/assets always render in the visible top grid or list (optionally grouped by category).
  - Non-active (`INACTIVE`, `CLOSED`, `FROZEN`) entries collapse inside a native `<details>`/`<summary>` disclosure (`Show` / `Hide` with per-status breakdown counts) so deactivated cards or closed accounts stay out of sight until expanded.
  - On the `/wealth` dashboard, the **Accounts**, **Liabilities**, and **Assets** snapshots render **ACTIVE entries only** (max 4 each) — inactive/frozen/closed items are never shown there; full management including non-active statuses lives on `/wealth/accounts` and `/wealth/assets`.
- **Multi-Currency Precision:** Balances, summaries, and charts are strictly bucketed by ISO currency code (`INR`, `USD`, `EUR`, `GBP`, `AED`, `SGD`, `AUD`, `CAD`, `CHF`, `JPY`, `CNY`, `SAR`, `QAR`, `KWD`, `NZD`, `HKD`) and never mixed.
- **Broker Portfolio Integrations (`/wealth/brokers` & `BrokerIntegrationBlade`):**
  - Two-tab blade (`Connect New` and `Connected`) + full management page.
  - **Zerodha Kite Connect** (`OAUTH_DAILY` daily request-token flow) & **Upstox** (`OAUTH_DAILY` or long-lived `ANALYTICS_TOKEN`).
  - Automatic or user-selected Stock Portfolio & Mutual Fund target accounts, synced holdings (`BrokerHolding` with average buy price, LTP, invested value, current value, P&L, day change), daily/historical trade import (Upstox auto-chunked by Indian Financial Year up to 3 FYs), plus CSV/Holdings backfill importer (`/api/integrations/brokers/import-csv`).
- **Account & Asset Detail (`/wealth/accounts/[accountId]`):**
  - Adapts automatically for physical assets (`isPhysicalAssetType(type)`): breadcrumbs point to **Assets** (`/wealth/assets`), primary CTA reads **Edit asset** (`AssetFormModal`), post-delete returns to `/wealth/assets`, and bank-statement **Import statement** / **Merge** actions are hidden.
  - Chronological ledger with running `balanceAfter`, inline `TransactionFormModal` add/edit/delete, Broker Holdings table & sync button, voucher/gift-card encrypted `PIN` reveal, maturity amount/end date (`FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `PPF`), and payment due dates.
  - **Merge Account (`MergeAccountModal`):** Atomically transfers transactions (deduping `externalTradeId` and recalculating chronological running balances via batched `UNNEST`), reassigns email imports, sums balances, and deletes the source account.
  - **Bulk Delete (`BulkDeleteAccountModal`):** Multi-select deletion of accounts.
- **Statement Import (`/wealth/statements/import`):** Upload CSV, XLSX, text, or password-protected PDF bank/card statements; unlock PDFs in-process with stored/prompted passwords, inspect parsed transactions, deduplicate against existing ledger rows, and import into any target account.

### 3.4 Zero-Knowledge Credentials & 2FA (`/credentials`, `/credentials/account`, `/credentials/bank`)

- **Three Focused Views:** App Logins (`APP`), Live 2FA Authenticators (`AUTH`), and Banking Secrets (`BANK` — netbanking password, ATM PIN, UPI PIN, mobile app PIN, transaction PIN) sharing unified search and sort toolbars (`Recently added`, `Name (A–Z)`, `Recently accessed`).
- **2FA TOTP & QR Scanner (`AuthenticatorCard`, `QRScannerModal`, `PasswordForm`):** Live 30-second countdown ring + one-click code copy with envelope-decrypted issuer/account labels; add secrets manually (`Add manually` → `PasswordForm` `authenticatorOnly` mode) or scan QR codes via live camera or uploaded screenshot (`jsqr` + `parseOtpAuthUri`).
- **Recovery & Security:** Master password setup (`VaultSetupModal`), offline 64-character recovery key + 3 security questions (`RecoverySetupModal`), master password rotation, and RSA-OAEP family key synchronization.

### 3.5 Tri-Mode Markdown Notes (`/notes`)

- **Modes & Workspace (`NotesClient.tsx`, `NoteEditor.tsx`):** Collapsible page-index sidebar (`PanelLeftClose`/`PanelLeftOpen`) paired with seamless switching between **Rich Text** (TipTap WYSIWYG with headings, highlight, links, code blocks, tables), **Raw Markdown**, and **Rendered GFM Preview** (`NoteMarkdown` supporting GFM tables & Mermaid diagrams).
- **Checklists, Images & Organization:** Nested task-list checkboxes, clipboard image paste & file upload (`/api/notes/[id]/images`), color accents, pinning, archiving, and debounced auto-save.

### 3.6 Reminders & Calendar (`/reminders`, `/reminders/calendar-view`)

- Create/edit reminders across categories (`DOCUMENT`, `PAYMENT`, `INSURANCE`, `SUBSCRIPTION`, `PERSONAL`), recurrence (`NONE`, `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), custom lead-day pills (`notifyDaysBefore`), channel toggles (`notifyInApp`, `notifyByEmail`), and inline `+1d` / `+1w` quick snooze buttons on due-today/overdue items.
- Switch between filterable List view and Monthly Calendar grid showing scheduled reminders, upcoming credit-card/loan dues, and document expiries.

### 3.7 Vaulty Agent (`/agent`) & AI Chat (`/chat`)

- **Vaulty Agent (`/agent` — `VaultyAgentClient.tsx`):** Dedicated autonomous Life-Ops workspace featuring 8 one-click mission templates (_Life-Admin Audit_, _Cashflow Guardian_, _Renewal Plan_, _Spend Detective_, _UAE Compliance_, _Tax Readiness_, _Family Readiness_, _Portfolio Pulse_), Confirm-to-Execute vs. Low-risk auto-run `Switch`, pending `AgentAction` approvals queue, and `AgentRun` execution history.
- **MCP Access (`/agent/mcp` — `McpAccessClient.tsx`):** Generate and revoke SHA-256 hashed, expiring, least-privilege Bearer tokens (`vlt_mcp_...`) for external MCP clients (Claude Desktop, Cursor, Antigravity) over `POST /api/mcp`, complete with ready-to-copy `mcpServers` JSON snippets.
- **AI Chat (`/chat` — `ChatClient.tsx`):** Multi-session conversational workspace (`ChatSession` + `AgentRun` + `AgentAction`) with SSE streaming, collapsible tool-execution traces, tabbed **Missions | History** sidebar/mobile drawer, Confirm-to-Execute vs. Low-risk auto-run `Switch`, 3-line composer, hybrid semantic + keyword document search (`DocumentEmbedding`, default 12 items / up to 30), cross-module read tools, and strict Zero-Knowledge isolation excluding all credential vaults.

### 3.8 Email Sync (`/email-sync` & `/wealth/email-sync`)

- Connect **Gmail**, **Outlook**, or configure a custom **Inbound Forwarding** alias (`@inbound.example.com`) + allowed senders whitelist.
- Manual or background-cron scan discovers **Transactions**, **Documents**, and **Reminders**, surfacing confidence badges and one-click **Import** / **Account Assignment** / **Dismiss** controls.

### 3.9 Granular Family Sharing (`/family`, `/family/accept`, `/family/[ownerId]/*`, `/family/documents`, `/family/wealth`, `/family/credentials`, `/family/notes`, `/family/reminders`)

- Invite household members by email (7-day expiring token) with independent toggles for **Documents**, **Wealth**, **Credentials**, **Reminders**, and **Notes**, side-by-side **Shared by you** / **Shared with you** cards, and a unified status-badged member list (pending & accepted).
- Accept/reject flows (`/family/accept?token=...`), instant permission updates or revocation by the owner, and dedicated read-only views per owner or aggregated across shared family members — including end-to-end client-side credential decryption when the member holds a wrapped `FamilyCredentialKey`.

### 3.10 Settings, Notifications & Search (`/settings`, `/notifications`, `/search`)

- **Settings (`/settings`):** Five-tab layout (**Profile**, **Security**, **Cloud & Email Sync**, **AI Summary**, **Danger zone**) with a sticky desktop section-index sidebar and sticky mobile/tablet section jump pills covering profile overview, Google Drive sync/disconnect/wipe Drive AI mirrors (`/api/user/drive-docs`), App Lock PIN & WebAuthn Passkey management, Master Password change & recovery key setup, PDF Password personal values & institution templates (`PdfPasswordSettings`), Web Push toggle (`PushNotificationSetup`), Inbound Email forwarding setup, Session Revocation (`Sign out all devices`), Full-Vault `.zip` Takeout download (`/api/user/takeout`), and irreversible Account Deletion.
- **Notifications (`/notifications` & `NotificationsBell`):** Unread badge, filterable feed, mark-one / mark-all read, and deep links to target items.
- **Search (`/search`):** Dedicated full-page vault search experience.
