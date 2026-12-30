# Vaulty

**Vaulty** is a **Zero-Knowledge Autonomous Life-Ops AI Agent** and private personal/household information space built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, and PostgreSQL (Prisma).

It pairs a **multi-tool Gemini AI agent with SSE streaming, proactive Life-Ops missions, hybrid semantic/keyword search, and human-in-the-loop Confirm-to-Execute actions** with **Google Drive-backed documents (English & Arabic OCR) & multi-page camera scans**, a **zero-knowledge password & 2FA authenticator vault** (strictly isolated from AI), **multi-currency wealth & physical asset ledgers with Zerodha/Upstox broker sync**, **tri-mode Markdown notes**, **Gmail / Outlook / inbound-email auto-sync**, **recurring reminders**, and **granular per-module family sharing**.

> **Try it instantly:** Launch the browser-only interactive sandbox at `/demo` (no sign-in required) to test live agent missions, Confirm-to-Execute approvals, client-side AES-256-GCM decryption, and Global + UAE sample records.

---

## Core Capabilities

### 1. Documents, Nested Folders & Multi-Page Camera Scanner

- **Google Drive as Storage Backend & Global/UAE/India Packs:** Files sync cleanly into a managed `Vaulty/` hierarchy (`Documents/`, `Extracted Text/`, `AI Summaries/`, `AI Interpretations/`) with incremental Drive `changes.list` syncing, webhook push support, and curated **Global Household**, **UAE & Dubai** (`Emirates ID`, `Ejari`, `DEWA/RTA`), and **India Resident** (`Aadhaar/PAN`, `ITR/EPF`, `Property/RC`) starter folder packs.
- **4-Corner Perspective Scanner:** Live camera capture or image import with Heckbert projective perspective warping (`color`, B&W `document`, or `grayscale` enhancement), rotation, multi-page PDF stitching, and **Append Page** support to merge new scans onto existing Drive PDFs.
- **Sharing & Expiry Tracking:** Direct read-only folder sharing (recursive hierarchy inheritance), expiring document triage, and public share links with optional passwords, expiry dates, and max view counters.

### 2. Autonomous Vaulty Agent, Bilingual OCR & Hybrid Search

- **Multi-Tool Autonomous Agent (`/ai-assistant/agent` & `/ai-assistant/chat`):** Dedicated **Vaulty Agent** (`/ai-assistant/agent`) hub and **AI Chat** (`/ai-assistant/chat`) powered by Gemini function calling (`@google/genai`) across Documents, Wealth, Reminders, Notes, and Email Sync with real-time SSE streaming, collapsible tool-execution traces (`AgentStepsTrace`), a `Switch` toggle between Confirm-to-Execute and Low-risk auto-run, and **human-in-the-loop action cards** (`AgentRun` & `AgentAction`).
- **Visible Planning, Run Metrics & Self-Critique:** The agent publishes an explicit numbered **plan** (`submit_plan`) before acting, reports per-run **impact metrics** (tool calls, actions proposed/executed, documents referenced, memories used), verifies its own draft against tool outputs before streaming, and remembers durable user facts/preferences across sessions via `AgentMemory` (`remember_fact` / `recall_memories`). Responses follow the user's language (English or Arabic).
- **Zero-Knowledge Boundary:** Client-encrypted passwords, banking PINs, and 2FA TOTP seeds in `PasswordVault` are strictly excluded from all AI tool declarations and prompts.
- **8 Proactive Life-Ops Missions:** One-click & scheduled (`GET /api/cron/agent-briefing`, daily rotation) autonomous workflows: **30-Day Life-Admin Audit**, **Bill & Cashflow Guardian**, **Document Renewal Orchestrator**, **Subscription & Spend Detective**, **UAE & Visa Compliance Check**, **Tax & Audit Readiness Pack**, **Family Emergency Readiness**, and **Investment & Broker Pulse**.
- **External MCP Server (`/connections/mcp` & `/api/mcp`):** Expose Vaulty's authorized read/propose tools and resources to external agents (Claude Desktop, Cursor, Antigravity) over Streamable HTTP JSON-RPC 2.0 using SHA-256 hashed, expiring, least-privilege Bearer tokens (`McpToken`) with rate limiting, audit logs, and Zero-Knowledge credential isolation.
- **Bilingual Arabic + English OCR & Hybrid Search (`DocumentEmbedding`):** Durable `AiJob` worker queue (`yarn ai:worker` or `/api/cron/ai-worker`) with 3-key rotation and 30s cooldowns extracts English and Arabic records (including UAE Emirates ID, Visa, Ejari, DEWA, and RTA documents) and indexes them via cosine vector similarity + keyword ranking (`text-embedding-004` with local lexical trigram fallback).

### 3. Zero-Knowledge Credentials Vault, 2FA & App Lock

- **Client-Side Envelope Encryption:** Master password derives a `256`-bit KEK via `600,000`-iteration `PBKDF2-HMAC-SHA256`; every app credential, banking secret, and TOTP seed gets its own random `256`-bit `AES-GCM` DEK wrapped with your KEK before leaving the browser.
- **Live 2FA Authenticator:** Zero-dependency RFC 6238 TOTP generator with `otpauth://` live camera/screenshot QR scanning and 30-second countdown timers.
- **Banking Secrets & PINs:** Dedicated fields for netbanking password, ATM PIN, UPI PIN, mobile app PIN, and transaction PIN.
- **Cross-Device App Lock & Offline Recovery:** Lock automatically after 5 minutes of inactivity and unlock quickly via a 4-digit PIN (wrapping the vault key locally/cross-device) or WebAuthn Passkey. Includes an offline 64-character recovery key and security questions (`timingSafeEqual` verification).

### 4. Multi-Currency Wealth Ledger, Physical Assets, Brokers & Statement Import

- **3-Tab Wealth Hub (`/my-vault/wealth`, `Overview`, `Accounts`, `Assets`):**
  - Tracks **14 financial/liability types** (`SAVINGS_ACCOUNT`, `CURRENT_ACCOUNT`, `CREDIT_CARD`, `MUTUAL_FUND`, `STOCK_PORTFOLIO`, `LOAN`, `PPF`, `PF`, `FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `GIFT_CARD`, `VOUCHER`, `CASH`, `OTHER`) separately from **6 estimated physical asset types** (`REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`) so approximate property valuations never distort exact net worth or cash/investment donuts.
  - **Overview (`?view=overview`), Accounts (`?view=accounts`), Assets (`?view=assets`):** Instant tab switching on `/my-vault/wealth` (with `/my-vault/wealth/accounts` and `/my-vault/wealth/assets` redirecting cleanly), plus dedicated `/my-vault/wealth/transactions`, `/my-vault/wealth/brokers`, and `/my-vault/wealth/statements/import` pages.
  - **Active-First Listings:** Active accounts/assets appear immediately at the top; `INACTIVE`, `CLOSED`, and `FROZEN` items stay tucked inside an expandable accordion.
- **Strict ISO Currency Separation:** Multi-currency balances (`INR`, `USD`, `EUR`, `GBP`, `AED`, `SGD`, etc.) are always aggregated per currency and never blindly summed.
- **Zerodha & Upstox Portfolio Sync:** Connect brokers via OAuth or Upstox Analytics Token (`BROKER_HTTP_PROXY_URL` proxy supported), sync equity & mutual fund holdings (`BrokerHolding`), pull daily/historical trades (auto-chunked by Indian Financial Year for Upstox), or backfill Console CSVs.
- **Statement Import, Account Merge & Chronological Ledgers:** Parse CSV, XLSX, text, and **password-protected PDF bank statements unlocked strictly in-process** using encrypted user templates; merge accounts cleanly with `externalTradeId` deduplication and chronological running-balance recalculation (`UNNEST`).

### 5. Tri-Mode Markdown Notes

- Switch fluidly between **Rich Text (TipTap)**, **Raw Markdown**, and **GFM Preview** (supporting tables, Mermaid diagrams, nested checklists, clipboard image paste/upload, colors, pinning, and archiving).

### 6. Multi-Source Email Auto-Sync & Inbound Forwarding

- Connect **Gmail**, **Outlook (Microsoft Graph)**, or forward bills/statements directly to your private `INBOUND_EMAIL_DOMAIN` alias (default `inbound.example.com`, verified with Svix webhooks + sender allowlists).
- AI discovers transactions, PDF documents/policies/invoices, and upcoming payment reminders, auto-importing high-confidence matches and queuing ambiguous items for review.

### 7. Reminders, Multi-Channel Notifications & Family Sharing

- Scheduled list & monthly calendar views for personal reminders, credit card/loan dues, and document expiries, delivered via In-App Inbox, Resend email, and encrypted Web Push (VAPID).
- **Granular Family Sharing:** Invite household members by email with independent read-only toggles per module (**Documents**, **Wealth**, **Credentials**, **Reminders**, **Notes**), plus RSA-OAEP wrapped end-to-end key sharing for credentials.

### 8. Omnibox (`Ctrl + K`) & Full-Vault ZIP Takeout

- Instant keyboard palette searching pages, documents, folders, accounts, credentials, and reminders.
- Export a portable `.zip` archive anytime (`profile.json`, CSV ledgers, encrypted credential envelopes, reminders, document metadata/AI outputs, and original binaries).

---

## Tech Stack

| Layer                   | Technology                                                                                                    |
| :---------------------- | :------------------------------------------------------------------------------------------------------------ |
| **Framework & UI**      | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5.9`, Tailwind CSS `v4`, `lucide-react` |
| **Database & ORM**      | PostgreSQL + Prisma `6.3` (**47 models**, **25 enums**, atomic DB rate limiter)                               |
| **Authentication**      | Auth.js v5 (`next-auth@5.0.0-beta.32`, `@auth/prisma-adapter`) with Google OAuth & Resend Magic Links         |
| **AI & Document Tools** | `@google/genai`, `pdf-lib`, `pdfjs-dist`, `react-pdf`, `jsqr`, `xlsx`, `fflate`, `mermaid`, `@tiptap/*`       |
| **Email & Push**        | `resend`, `googleapis`, Microsoft Graph REST v1.0, `web-push` + PWA Service Worker (`public/sw.js`)           |
| **Testing & Quality**   | Vitest `5.1`, Playwright `1.65`, ESLint `9`, Prettier `3.10`, Husky + lint-staged, CodeQL                     |

---

## Quick Start

### 1. Install & Configure

```bash
corepack enable
yarn install --immutable
cp .env.example .env
```

Minimum required variables in `.env` for local development:

- `DATABASE_URL` — PostgreSQL connection string
- `AUTH_SECRET` — Random secret (32+ chars; `openssl rand -hex 32`)
- `CSRF_SECRET` — Separate random secret (32+ chars)
- `CRON_SECRET` — Random secret for cron endpoints (32+ chars)
- `NEXTAUTH_URL="http://localhost:3000"`
- `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — For Google sign-in & Drive storage
- `GEMINI_API_KEY_1` — For AI document extraction, chat, and email classification

See [`.agent/DEVELOPMENT.md`](.agent/DEVELOPMENT.md), [`.agent/ENVIRONMENT_AND_CONFIGURATION.md`](.agent/ENVIRONMENT_AND_CONFIGURATION.md), and [`.env.example`](.env.example) for the complete reference including Resend inbound forwarding, Outlook OAuth, VAPID Web Push, Zerodha/Upstox broker endpoints/proxies, dedicated encryption key overrides, and dynamic rate limits.

### 2. Initialize Database & Run

```bash
yarn db:generate
yarn db:migrate
yarn dev
```

Open [http://localhost:3000](http://localhost:3000).

### 3. Optional Standalone Workers & Utilities

```bash
# Continuous AI document extraction worker
yarn ai:worker

# Continuous Gmail / Outlook email sync worker
yarn worker:email
```

### 4. Verification & Testing

```bash
yarn type-check   # Strict TypeScript check
yarn lint         # ESLint across repository
yarn test         # Vitest unit & API route tests
yarn test:e2e     # Playwright Chromium E2E suite
yarn build        # Production build
```

---

## Documentation Architecture (`.agent/`)

For deep technical documentation generated directly from the codebase, start at [`.agent/AGENTS.md`](.agent/AGENTS.md):

| Guide                                                                             | Contents                                                                |
| :-------------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| [**`AGENTS.md`**](.agent/AGENTS.md)                                               | AI agent entry point, routing map, and safe change workflow             |
| [**`PRODUCT.md`**](.agent/PRODUCT.md)                                             | App surfaces, navigation routes, and module business rules              |
| [**`ARCHITECTURE.md`**](.agent/ARCHITECTURE.md)                                   | Runtime topology, `proxy.ts`, AI/email/broker workers, MCP, i18n        |
| [**`PROJECT_STRUCTURE.md`**](.agent/PROJECT_STRUCTURE.md)                         | Annotated repository directory and file map                             |
| [**`API.md`**](.agent/API.md)                                                     | Catalog of all 130 route handlers under `src/app/api/`                  |
| [**`DATA_MODEL.md`**](.agent/DATA_MODEL.md)                                       | All 47 Prisma models, 25 enums, and 13 migrations                       |
| [**`SECURITY_AND_CRYPTO.md`**](.agent/SECURITY_AND_CRYPTO.md)                     | Zero-knowledge crypto, App Lock, recovery, authz, CSRF, rate limits     |
| [**`CODING_CONVENTIONS.md`**](.agent/CODING_CONVENTIONS.md)                       | Server/client boundaries, Prisma `UNNEST`, validation, `pdf-lib`, i18n  |
| [**`NEXTJS_GUIDELINES.md`**](.agent/NEXTJS_GUIDELINES.md)                         | Next.js 16 App Router, `proxy.ts`, `instrumentation.ts`, React 19       |
| [**`UI_DESIGN_SYSTEM.md`**](.agent/UI_DESIGN_SYSTEM.md)                           | Theme tokens, `src/components/ui/` primitives, modals/blades, shell     |
| [**`ERROR_HANDLING.md`**](.agent/ERROR_HANDLING.md)                               | API error helpers, DB wake-up detection, error boundaries, sanitization |
| [**`TESTING.md`**](.agent/TESTING.md)                                             | Vitest unit suite (59 files), Playwright E2E, CI quality gates          |
| [**`DEVELOPMENT.md`**](.agent/DEVELOPMENT.md)                                     | Local setup, Yarn 4 scripts, standalone workers, troubleshooting        |
| [**`ENVIRONMENT_AND_CONFIGURATION.md`**](.agent/ENVIRONMENT_AND_CONFIGURATION.md) | `.env` variables, `env-validation.ts`, `next.config.ts`, `constants.ts` |
| [**`DEPLOYMENT_AND_OPERATIONS.md`**](.agent/DEPLOYMENT_AND_OPERATIONS.md)         | Vercel build, `vercel.json` cron, GitHub Actions, Husky hooks           |
