# Vaulty

**Vaulty** is a private, self-hostable **personal and household information space** built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, and PostgreSQL (Prisma).

It brings together **Google Drive-backed documents & multi-page camera scans**, **Gemini AI extraction & grounded chat**, a **zero-knowledge password & 2FA authenticator vault**, **multi-currency wealth & physical asset ledgers with Zerodha/Upstox broker sync**, **tri-mode Markdown notes**, **Gmail / Outlook / inbound-email auto-sync**, **recurring reminders**, and **granular per-module family sharing**.

---

## Core Capabilities

### 1. Documents, Nested Folders & Multi-Page Camera Scanner

- **Google Drive as Storage Backend:** Files sync cleanly into a managed `Vaulty/` hierarchy (`Documents/`, `Extracted Text/`, `AI Summaries/`, `AI Interpretations/`) with incremental Drive `changes.list` syncing and webhook push support.
- **4-Corner Perspective Scanner:** Live camera capture or image import with Heckbert projective perspective warping (`color`, B&W `document`, or `grayscale` enhancement), rotation, multi-page PDF stitching, and **Append Page** support to merge new scans onto existing Drive PDFs.
- **Sharing & Expiry Tracking:** Direct read-only folder sharing (recursive hierarchy inheritance), expiring document triage, and public share links with optional passwords, expiry dates, and max view counters.

### 2. Gemini AI Document Understanding & Grounded Chat

- **Durable Background Queue (`AiJob`):** Uploads or batch AI runs enqueue jobs processed asynchronously by cron or a standalone worker (`yarn ai:worker`) with heartbeats, automatic stale-job recovery, and multi-key (`GEMINI_API_KEY_1..3`) rotation + 30-second rate-limit cooldowns.
- **Structured Outputs:** Extracts OCR text, Markdown summaries, plain-language interpretations, document classifications, and confidence-scored important dates (auto-populating expiry/reminder tracking).
- **Grounded Multi-Turn Chat (`/chat` & Document Q&A):** Ask natural-language questions answered with citations linked directly back to your documents.

### 3. Zero-Knowledge Credentials Vault, 2FA & App Lock

- **Client-Side Envelope Encryption:** Master password derives a `256`-bit KEK via `600,000`-iteration `PBKDF2-HMAC-SHA256`; every app credential, banking secret, and TOTP seed gets its own random `256`-bit `AES-GCM` DEK wrapped with your KEK before leaving the browser.
- **Live 2FA Authenticator:** Zero-dependency RFC 6238 TOTP generator with `otpauth://` live camera/screenshot QR scanning and 30-second countdown timers.
- **Banking Secrets & PINs:** Dedicated fields for netbanking password, ATM PIN, UPI PIN, mobile app PIN, and transaction PIN.
- **Cross-Device App Lock & Offline Recovery:** Lock automatically after 5 minutes of inactivity and unlock quickly via a 4-digit PIN (wrapping the vault key locally/cross-device) or WebAuthn Passkey. Includes an offline 64-character recovery key and security questions (`timingSafeEqual` verification).

### 4. Multi-Currency Wealth Ledger, Physical Assets, Brokers & Statement Import

- **Financial Accounts vs. Fixed/Physical Assets:**
  - Tracks **14 financial/liability types** (`SAVINGS_ACCOUNT`, `CURRENT_ACCOUNT`, `CREDIT_CARD`, `MUTUAL_FUND`, `STOCK_PORTFOLIO`, `LOAN`, `PPF`, `PF`, `FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `GIFT_CARD`, `VOUCHER`, `CASH`, `OTHER`) separately from **6 estimated physical asset types** (`REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`) so approximate property valuations never distort exact net worth or cash/investment donuts.
  - **Active-First Listings:** Active accounts/assets appear immediately at the top; `INACTIVE`, `CLOSED`, and `FROZEN` items stay tucked inside an expandable accordion.
- **Strict ISO Currency Separation:** Multi-currency balances (`INR`, `USD`, `EUR`, `GBP`, `AED`, `SGD`, etc.) are always aggregated per currency and never blindly summed.
- **Zerodha & Upstox Portfolio Sync:** Connect brokers via OAuth or Upstox Analytics Token (`BROKER_HTTP_PROXY_URL` proxy supported), sync equity & mutual fund holdings (`BrokerHolding`), pull daily/historical trades (auto-chunked by Indian Financial Year for Upstox), or backfill Console CSVs.
- **Statement Import, Account Merge & Chronological Ledgers:** Parse CSV, XLSX, text, and **password-protected PDF bank statements unlocked strictly in-process** using encrypted user templates; merge accounts cleanly with `externalTradeId` deduplication and chronological running-balance recalculation (`UNNEST`).

### 5. Tri-Mode Markdown Notes

- Switch fluidly between **Rich Text (TipTap)**, **Raw Markdown**, and **GFM Preview** (supporting tables, Mermaid diagrams, nested checklists, clipboard image paste/upload, colors, pinning, and archiving).

### 6. Multi-Source Email Auto-Sync & Inbound Forwarding

- Connect **Gmail**, **Outlook (Microsoft Graph)**, or forward bills/statements directly to your private `@inbound.example.com` alias (verified with Svix webhooks + sender allowlists).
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
| **Framework & UI**      | Next.js `16.4.6` (App Router, Turbopack), React `19.3.1`, TypeScript `5.9`, Tailwind CSS `v4`, `lucide-react` |
| **Database & ORM**      | PostgreSQL + Prisma `6.3` (**42 models**, **22 enums**, atomic DB rate limiter)                               |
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

See [`.agents/DEVELOPMENT.md`](file:///d:/GitHub/Vaulty/.agents/DEVELOPMENT.md) and [`.env.example`](file:///d:/GitHub/Vaulty/.env.example) for the complete reference including Resend inbound forwarding, Outlook OAuth, VAPID Web Push, Zerodha/Upstox broker endpoints/proxies, dedicated encryption key overrides, and dynamic rate limits.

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

## Documentation Architecture (`.agents/`)

For deep technical documentation generated directly from the codebase:

| Guide                                                                                   | Contents                                                                             |
| :-------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| [**`AGENTS.md`**](file:///d:/GitHub/Vaulty/.agents/AGENTS.md)                           | Engineering rules, AI agent workflow, and full repository map                        |
| [**`PRODUCT.md`**](file:///d:/GitHub/Vaulty/.agents/PRODUCT.md)                         | Modules, navigation hierarchy, business logic, and user flows                        |
| [**`ARCHITECTURE.md`**](file:///d:/GitHub/Vaulty/.agents/ARCHITECTURE.md)               | Middleware gate (`proxy.ts`), Drive, Gemini AI queue, Email Sync, Brokers & PWA      |
| [**`SECURITY_AND_CRYPTO.md`**](file:///d:/GitHub/Vaulty/.agents/SECURITY_AND_CRYPTO.md) | Zero-knowledge crypto, App Lock, Recovery, RSA-OAEP Family keys, CSRF & Rate Limits  |
| [**`DATA_MODEL.md`**](file:///d:/GitHub/Vaulty/.agents/DATA_MODEL.md)                   | Full catalog of all 41 Prisma models, 20 enums, indexes, and 7 migrations            |
| [**`API.md`**](file:///d:/GitHub/Vaulty/.agents/API.md)                                 | Complete REST API reference covering all 106 route handlers                          |
| [**`DEVELOPMENT.md`**](file:///d:/GitHub/Vaulty/.agents/DEVELOPMENT.md)                 | Full env reference, Yarn scripts, CI/Cron workflows & troubleshooting                |
| [**`CODING_CONVENTIONS.md`**](file:///d:/GitHub/Vaulty/.agents/CODING_CONVENTIONS.md)   | DB transaction safety (`UNNEST`), client/server splits, validation & redaction rules |
| [**`UI_DESIGN_SYSTEM.md`**](file:///d:/GitHub/Vaulty/.agents/UI_DESIGN_SYSTEM.md)       | Obsidian Atelier / Warm Alabaster tokens, UI primitives & shell architecture         |
