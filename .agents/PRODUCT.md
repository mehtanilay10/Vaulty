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
- **Group 2 — AI & sharing:** 7. **AI Chat** (`/chat`) — Document-grounded multi-turn Q&A 8. **Email Sync** (`/email-sync`) — Unified Gmail, Outlook & inbound forwarding inbox scanner 9. **Family** (`/family`) — Household member invitations and per-module read-only portals

### Mobile Bottom Navigation (`src/components/shell/MobileNav.tsx`)

- Primary tabs: `Home` (`/dashboard`), `Documents`, `Wealth`, `Credentials`, and `More` sheet drawer (`+ Scan Doc`, `+ App Pass`, `+ 2FA Auth`, `+ Account`, `+ Note`, `+ Reminder`, plus `Folders`, `Shared with me`, `Reminders & Dates`, `Notes & Lists`, `Family Sharing`, `AI Assistant`, `Email Sync`, `Notifications`, `Settings & Security`).

### Top Navbar & Global Command Palette (`Navbar.tsx`, `CommandPalette.tsx`, `PageHeader.tsx`)

- **`Ctrl + K` / `Cmd + K` Omnibox (`CommandPalette.tsx`):** Shows 10 quick pages with module-matched icons (when query is empty) and runs live debounced queries against `/api/search/omni` across Documents, Folders, Wealth accounts, Credentials, and Reminders.
- **Upload Split Button (`UploadModal` + `CameraScanModal`):** Disabled gracefully with guidance until Google Drive is connected. The chevron dropdown (`Navbar.tsx`) groups quick-create actions: _Documents_ (Upload document, Scan document), _Credentials_ (Add app login, Add bank login, Add authentication → `/credentials?tab=AUTH&action=new`), and _Wealth & planning_ (Add wealth account → `/wealth/accounts?action=new`, Add asset → `/wealth/accounts?action=new&kind=asset`, New note, New reminder).
- **Breadcrumbs (`PageHeader.tsx`):** Every App Router route under `src/app/(app)/` maps to static or dynamic breadcrumbs and pairs with a matching `loading.tsx` skeleton.

---

## 2. Public & Authentication Surfaces

- **Landing Page (`/` — `src/app/page.tsx`):** Editorial hero showcase with cursor-reactive 3D workspace preview, scroll-driven 5-chapter 3D scrollytelling tour (`ScrollStage`: _Documents_, _Wealth_, _Credentials_, _Reminders_, _Notes_), interactive master-detail capability explorer across the 5 core modules and 4 supporting tools, security dossier, interactive module preview switcher, persistent `"Live demo"` / `"Try interactive demo"` CTAs linking to `/demo` (in header nav, hero, capability showcase, and footer CTA), and OAuth/email sign-in CTAs. The full-screen shield/orbiting-icons backdrop (`FullScreenVaultCanvas.tsx`) still exists in `src/components/landing/` but is currently unmounted from the page. Authenticated users are redirected automatically to `/dashboard`.
- **Interactive Sandbox (`/demo` — `src/app/demo/page.tsx`, `DemoWorkspace.tsx`, `DemoContext.tsx`):** Public, browser-only interactive workspace rendering the real `AppShell` (`Navbar`, `Sidebar`, `MobileNav`, `CommandPalette`, `PageHeader`) and production module client components (`DashboardOverviewClient`, `DocumentsOverviewClient`, `DocumentsClient`, `DocumentDetailClient`, `FoldersClient`, `FolderDetailClient`, `WealthClient`, `AccountsClient`, `AccountDetailClient`, `PasswordsClient`, `RemindersClient`, `ReminderCalendarClient`, `NotesClient`, `ChatClient`, `FamilyClient`), fed by in-memory sample data (`src/lib/demo-data.ts`) and a scoped `/api/*` `fetch` interceptor with on-demand `pdf-lib` PDF synthesis (`src/lib/demo-fetch.ts`), instant reset, and `"Create free vault"` conversion CTA.
- **First-Run Onboarding (`/onboarding` — `src/app/onboarding/`):** Guided wizard outside the app shell (`OnboardingWizard.tsx` wrapped in `AppLockProvider`) shown until `User.onboardingCompletedAt` is set. Steps: welcome → master password vault creation (`/api/passwords/setup`, KEK kept in memory for PIN key-wrap) → App Lock setup (4–6 digit PIN via `setupPin` + `wrapCryptoKey`, or WebAuthn passkey, or skip) → finish with optional inline Google Drive connect. `(app)/layout.tsx` redirects any authenticated user with `onboardingCompletedAt = null` to `/onboarding`; `POST /api/user/onboarding` marks completion (or resets with `{ completed: false }`). The Google Drive OAuth callback returns mid-onboarding users to `/onboarding?drive_connected=true` instead of `/settings`. Wizard step persists in `sessionStorage` across the OAuth round-trip.
- **Auth Flow (`/auth/signin`, `/auth/verify-request`, `/auth/signout`, `/auth/reset-password`):** Google OAuth (Drive + profile scopes), Resend email magic links, and token-validated vault master password reset.
- **Public Share Viewer (`/share/[token]`):** Standalone viewer supporting optional share passwords, expiration dates, max view limits, and direct file streaming (`/api/share/[token]/file`).
- **Offline Fallback (`/offline`):** Served by `sw.js` when network navigation fails.

---

## 3. Authenticated Workspace Modules

### 3.1 Dashboard (`/dashboard`)

- **Life Admin Readiness (`LifeAdminChecklist.tsx`):** 5-step household onboarding checklist tracking starter folder setup (with 1-click `POST /api/folders/templates`), first document, credentials + recovery key, first wealth account or reminder, and emergency family contact, persisted via `/api/user/onboarding`.
- Live stats strip, recent active **financial** accounts (`!isPhysicalAssetType(type) && status === "ACTIVE"`, multi-currency aware), upcoming reminders & expiring documents, recent documents carousel, and quick links into Vault modules.

### 3.2 Documents, Folders & Camera Scanner (`/documents`, `/documents/library`, `/documents/[documentId]`, `/folders`, `/folders/[folderId]`, `/shared`)

- **Upload & Multi-Page Scanner (`UploadModal`, `CameraScanModal`):**
  - Supports PDF, JPEG, PNG, WEBP up to `MAX_UPLOAD_SIZE` (default 50 MB).
  - Camera capture includes interactive **4-corner perspective cropping**, **color / B&W document / grayscale** enhancement filters, page rotation, drag-free multi-page stitching into one PDF, or **Append Page** to merge new camera scans into an existing PDF document (`POST /api/documents/[id]/append-page`).
- **Google Drive Storage & Sync:** Files mirror cleanly to `Vaulty/Documents/...` on the user's Google Drive, with on-demand Drive change sync and webhook push notifications. Deleted Drive files mark status `DELETED_EXTERNALLY`.
- **Document Detail (`/documents/[documentId]`):** Split viewer featuring zoomable PDF/image `DocumentViewer`, inline metadata & tag editing, `ShareModal` (public token links + folder shares), downloadable Drive link, Gemini AI tabs (**Summary**, **Plain-Language Interpretation**, **Extracted OCR Text**, **Important Dates** review/auto-reminders), and embedded **`DocumentQA`** assistant.
- **Bulk Actions & Expiring View:** Bulk delete/tag/move (`/api/documents/bulk`), batch AI trigger (`/api/documents/ai/batch`), and expiring document triage.

### 3.3 Wealth Ledger, Physical Assets, Brokers & Statements (`/wealth`, `/wealth/accounts`, `/wealth/accounts/[accountId]`, `/wealth/brokers`, `/wealth/transactions`, `/wealth/statements/import`)

- **Strict Separation of Financial Accounts vs. Fixed/Physical Assets:**
  - **Financial Accounts & Liabilities (14 types):** `SAVINGS_ACCOUNT`, `CURRENT_ACCOUNT`, `CREDIT_CARD`, `MUTUAL_FUND`, `STOCK_PORTFOLIO`, `LOAN`, `PPF`, `PF`, `GIFT_CARD`, `VOUCHER`, `FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `CASH`, `OTHER`. Managed via `AccountFormModal`.
  - **Fixed & Physical Assets (6 types):** `REAL_ESTATE` (Real Estate / Home), `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`. Managed via dedicated `AssetFormModal`.
  - **Separate Valuation & Charts:** On `/wealth`, `WealthSummaryCard` (Assets, Liabilities, Net Worth per currency), `Portfolio breakdown` donut chart, and `Your accounts` reflect **only financial accounts** (`!isPhysicalAssetType`), while fixed/physical assets live in a separate **Fixed & physical assets** section with an **Estimated asset valuation** summary (`Approximate` badge + type breakdown chips). On `/wealth/accounts`, `All Accounts` renders both sections cleanly separated.
- **Active-First Listing & Non-Active Accordion (`AccountList.tsx`):**
  - `ACTIVE` accounts/assets always render in the visible top grid.
  - Non-active (`INACTIVE`, `CLOSED`, `FROZEN`) entries collapse inside an accessible accordion (`Show` / `Hide` with per-status breakdown counts) so deactivated cards or closed accounts stay out of sight until expanded.
  - On the `/wealth` dashboard, the `Your accounts` and `Fixed & physical assets` snapshots render **ACTIVE entries only** (max 4 each) — inactive/frozen/closed accounts are never shown there; full management including non-active statuses lives on `/wealth/accounts`.
- **Multi-Currency Precision:** Balances, summaries, and charts are strictly bucketed by ISO currency code (`INR`, `USD`, `EUR`, `GBP`, `AED`, `SGD`, `AUD`, `CAD`, `CHF`, `JPY`, `CNY`, `SAR`, `QAR`, `KWD`, `NZD`, `HKD`) and never mixed.
- **Broker Portfolio Integrations (`/wealth/brokers` & `BrokerIntegrationBlade`):**
  - Two-tab blade (`Connect New` and `Connected`) + full management page.
  - **Zerodha Kite Connect** (`OAUTH_DAILY` daily request-token flow) & **Upstox** (`OAUTH_DAILY` or long-lived `ANALYTICS_TOKEN`).
  - Automatic or user-selected Stock Portfolio & Mutual Fund target accounts, synced holdings (`BrokerHolding` with average buy price, LTP, invested value, current value, P&L, day change), daily/historical trade import (Upstox auto-chunked by Indian Financial Year up to 3 FYs), plus CSV/Holdings backfill importer (`/api/integrations/brokers/import-csv`).
- **Account Detail & Operations (`/wealth/accounts/[accountId]`):**
  - Chronological ledger with running `balanceAfter`, inline `TransactionFormModal` add/edit/delete, Broker Holdings table & sync button, voucher/gift-card encrypted `PIN` reveal, maturity amount/end date (`FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `PPF`), and payment due dates.
  - **Merge Account (`MergeAccountModal`):** Atomically transfers transactions (deduping `externalTradeId` and recalculating chronological running balances via batched `UNNEST`), reassigns email imports, sums balances, and deletes the source account.
  - **Bulk Delete (`BulkDeleteAccountModal`):** Multi-select deletion of accounts.
- **Statement Import (`/wealth/statements/import`):** Upload CSV, XLSX, text, or password-protected PDF bank/card statements; unlock PDFs in-process with stored/prompted passwords, inspect parsed transactions, deduplicate against existing ledger rows, and import into any target account.

### 3.4 Zero-Knowledge Credentials & 2FA (`/credentials`, `/credentials/account`, `/credentials/bank`)

- **Three Focused Views:** App Logins (`APP`), Live 2FA Authenticators (`AUTH`), and Banking Secrets (`BANK` — netbanking password, ATM PIN, UPI PIN, mobile app PIN, transaction PIN).
- **2FA TOTP & QR Scanner (`AuthenticatorCard`, `QRScannerModal`):** Live 30-second countdown ring + one-click code copy; add secrets manually or scan QR codes via live camera or uploaded screenshot (`jsqr` + `parseOtpAuthUri`).
- **Recovery & Security:** Master password setup (`VaultSetupModal`), offline 64-character recovery key + 3 security questions (`RecoverySetupModal`), master password rotation, and RSA-OAEP family key synchronization.

### 3.5 Tri-Mode Markdown Notes (`/notes`)

- **Modes (`NoteEditor.tsx`):** Seamless switching between **Rich Text** (TipTap WYSIWYG with headings, highlight, links, code blocks, tables), **Raw Markdown**, and **Rendered GFM Preview** (`NoteMarkdown` supporting GFM tables & Mermaid diagrams).
- **Checklists, Images & Organization:** Nested task-list checkboxes, clipboard image paste & file upload (`/api/notes/[id]/images`), color accents, pinning, archiving, and debounced auto-save.

### 3.6 Reminders & Calendar (`/reminders`, `/reminders/calendar-view`)

- Create/edit reminders across categories (`DOCUMENT`, `PAYMENT`, `INSURANCE`, `SUBSCRIPTION`, `PERSONAL`), recurrence (`NONE`, `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), custom lead-day pills (`notifyDaysBefore`), and channel toggles (`notifyInApp`, `notifyByEmail`).
- Switch between filterable List view and Monthly Calendar grid showing scheduled reminders, upcoming credit-card/loan dues, and document expiries.

### 3.7 AI Chat (`/chat`)

- Multi-session conversational workspace (`ChatSession`) grounded strictly in OCR/extracted text across your Drive documents, returning inline source citation pills linking straight to `/documents/[id]`.

### 3.8 Email Sync (`/email-sync` & `/wealth/email-sync`)

- Connect **Gmail**, **Outlook**, or configure a custom **Inbound Forwarding** alias (`@inbound.example.com`) + allowed senders whitelist.
- Manual or background-cron scan discovers **Transactions**, **Documents**, and **Reminders**, surfacing confidence badges and one-click **Import** / **Account Assignment** / **Dismiss** controls.

### 3.9 Granular Family Sharing (`/family`, `/family/accept`, `/family/[ownerId]/*`, `/family/documents`, `/family/wealth`, `/family/credentials`, `/family/notes`, `/family/reminders`)

- Invite household members by email (7-day expiring token) with independent toggles for **Documents**, **Wealth**, **Credentials**, **Reminders**, and **Notes**.
- Accept/reject flows (`/family/accept?token=...`), instant permission updates or revocation by the owner, and dedicated read-only views per owner or aggregated across shared family members — including end-to-end client-side credential decryption when the member holds a wrapped `FamilyCredentialKey`.

### 3.10 Settings, Notifications & Search (`/settings`, `/notifications`, `/search`)

- **Settings (`/settings`):** Profile overview, Google Drive sync/disconnect/wipe Drive AI mirrors (`/api/user/drive-docs`), App Lock PIN & WebAuthn Passkey management, Master Password change & recovery key setup, PDF Password personal values & institution templates (`PdfPasswordSettings`), Web Push toggle (`PushNotificationSetup`), Inbound Email forwarding setup, Session Revocation (`Sign out all devices`), Full-Vault `.zip` Takeout download (`/api/user/takeout`), and irreversible Account Deletion.
- **Notifications (`/notifications` & `NotificationsBell`):** Unread badge, filterable feed, mark-one / mark-all read, and deep links to target items.
- **Search (`/search`):** Dedicated full-page vault search experience.
