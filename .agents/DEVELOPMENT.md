# Vaulty — Development, Workers & Testing Guide

---

## 1. Prerequisites & Runtime Versions

- **Node.js:** `22.x` (`.github/workflows/ci.yml` & `@types/node: ^22`)
- **Package Manager:** Yarn `4.5.3` (`corepack enable`)
- **Database:** PostgreSQL (local PostgreSQL or Neon serverless with pooled SSL connection)

---

## 2. Environment Variables (`.env` / `.env.local`)

Enumerated in [`.env.example`](../.env.example) and consumed by service modules:

### Core Auth, Database & Security

| Variable          | Required                    | Notes                                                                                  |
| :---------------- | :-------------------------- | :------------------------------------------------------------------------------------- |
| `DATABASE_URL`    | **Yes**                     | PostgreSQL connection string (`?sslmode=require` on Neon)                              |
| `AUTH_SECRET`     | **Yes (prod min 32 chars)** | Auth.js JWT secret + fallback key derivation secret in non-strict contexts             |
| `CSRF_SECRET`     | **Yes (prod min 32 chars)** | Dedicated HMAC-SHA256 CSRF cookie signing secret                                       |
| `CRON_SECRET`     | **Yes (prod min 32 chars)** | Bearer secret required by `/api/cron/*` endpoints                                      |
| `NEXTAUTH_URL`    | Recommended                 | Base URL (`http://localhost:3000` locally; enforces `useSecureCookies` for `https://`) |
| `ADMIN_EMAILS`    | Optional                    | Comma-separated emails allowed on `/api/admin/*` (fails closed if empty)               |
| `DEV_LOGIN_EMAIL` | Dev only                    | Default email for `GET /api/dev-login` when `NODE_ENV === "development"`               |

### OAuth, Storage, Email & Push

| Variable                                                                | Required                                     | Notes                                                                                                 |
| :---------------------------------------------------------------------- | :------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                              | **Yes (for Google sign-in / Drive / Gmail)** | Google OAuth client (`drive.file`, `drive.readonly`, `gmail.readonly`)                                |
| `GOOGLE_DRIVE_WEBHOOK_SECRET`                                           | Optional (min 32 chars)                      | Authenticates Google Drive watch channel push webhook                                                 |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID` | Optional                                     | Outlook Microsoft Graph integration (`consumers` default for personal MS accounts)                    |
| `RESEND_API_KEY`, `EMAIL_FROM`                                          | Optional                                     | Magic-link login, family invites, vault reset links, and reminder alerts                              |
| `RESEND_INBOUND_WEBHOOK_SECRET`, `INBOUND_EMAIL_DOMAIN`                 | Optional                                     | Svix webhook verification (`whsec_...`) and inbound forwarding domain (default `inbound.example.com`) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` | Optional                                     | Web Push notifications (P-256 VAPID keys + `mailto:` subject)                                         |

### Dedicated Encryption Key Overrides

| Variable                       | Default Fallback | Purpose                                                                         |
| :----------------------------- | :--------------- | :------------------------------------------------------------------------------ |
| `PDF_PASSWORD_SETTINGS_SECRET` | `AUTH_SECRET`    | Encrypts reusable PDF statement password templates (`src/lib/pdf-passwords.ts`) |
| `BROKER_TOKEN_SECRET`          | `AUTH_SECRET`    | Encrypts Zerodha/Upstox API keys, secrets & tokens (`src/lib/broker/crypto.ts`) |
| `WEALTH_PIN_SECRET`            | `AUTH_SECRET`    | Encrypts Gift Card / Voucher `pin` fields (`src/lib/server-crypto.ts`)          |

### Gemini AI & Broker Tuning

| Variable                                                                                                                                                                                                                                               | Default                                                                                | Notes                                                                                            |
| :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`                                                                                                                                                                                             | >= 1 required in prod                                                                  | Rotates automatically with 30s cooldown on HTTP 429                                              |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`                                                                                                                                                                                                                | `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`                                       | Primary and fallback models                                                                      |
| `GEMINI_EMBEDDING_MODEL`                                                                                                                                                                                                                               | `text-embedding-004`                                                                   | Gemini embedding model for hybrid document search (falls back to local lexical vectors offline)  |
| `AI_WORKER_BATCH_SIZE`, `AI_WORKER_BATCH_INTERVAL_MS`, `AI_WORKER_POLL_INTERVAL_MS`, `AI_WORKER_CONCURRENCY`, `AI_MIN_REQUEST_GAP_MS`, `AI_PROCESSING_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_RETRY_BASE_DELAY_MS`, `AI_RETRY_MAX_DELAY_MS`, `AI_WORKER_ID` | `2`, `180000`, `5000`, `2`, `60000`, `1800000` (30m), `5`, `3000`, `60000`, `worker-1` | AI worker tuning (`src/lib/ai/config.ts` & `src/lib/ai/worker.ts`)                               |
| `EMAIL_WORKER_POLL_INTERVAL_MS`                                                                                                                                                                                                                        | `300000` (5 min)                                                                       | Email worker loop sleep interval                                                                 |
| `VAULTY_SYNC_DEBUG`                                                                                                                                                                                                                                    | Empty                                                                                  | Verbose Google Drive sync tracing (`"true"` to enable)                                           |
| `LOCAL_USER_FIRST_NAME`, `LOCAL_USER_LAST_NAME`, `LOCAL_USER_PAN`, `LOCAL_USER_MOBILE`, `LOCAL_USER_DOB`                                                                                                                                               | Empty                                                                                  | Local-only PDF password candidates for `yarn emails:process` (never commit real values)          |
| `MAX_UPLOAD_SIZE`                                                                                                                                                                                                                                      | `52428800` (50 MB)                                                                     | Document upload cap                                                                              |
| `ZERODHA_API_BASE_URL`, `ZERODHA_LOGIN_URL`                                                                                                                                                                                                            | `https://api.kite.trade`, `https://kite.trade/connect/login`                           | SSRF-guarded server-only broker URLs                                                             |
| `UPSTOX_API_BASE_URL`, `UPSTOX_LOGIN_URL`                                                                                                                                                                                                              | `https://api.upstox.com`, Upstox v2 dialog URL                                         | SSRF-guarded Upstox URLs                                                                         |
| `BROKER_HTTP_PROXY_URL`                                                                                                                                                                                                                                | Empty                                                                                  | Optional HTTP/HTTPS proxy (e.g., static IP proxy for Upstox Analytics Token on serverless hosts) |

### Dynamic Per-Scope Rate Limit Overrides

Every preset in [`src/lib/rate-limits.ts`](../src/lib/rate-limits.ts) supports:

- `RATE_LIMIT_<SCOPE>_LIMIT`
- `RATE_LIMIT_<SCOPE>_WINDOW_MS`
  _(e.g., `RATE_LIMIT_DOCUMENTS_UPLOAD_LIMIT`, `RATE_LIMIT_SEARCH_OMNI_LIMIT`)._

### Build Options

- `ANALYZE=true`: Enables `@next/bundle-analyzer` when installed (`next.config.ts`).
- `FAST_BUILD=true`: Set by `yarn build:fast` (`package.json`).

---

## 3. Initial Local Setup

```bash
corepack enable
yarn install --immutable
cp .env.example .env
# Populate DATABASE_URL, AUTH_SECRET, CSRF_SECRET, CRON_SECRET, GOOGLE_*, GEMINI_API_KEY_1
yarn db:generate
yarn db:migrate
yarn dev
```

For quick local sign-in during `NODE_ENV=development` (after seeding or signing in once so the user row exists):

- Visit `http://localhost:3000/api/dev-login` (uses `DEV_LOGIN_EMAIL` or `?email=...`).

---

## 4. Yarn Scripts (`package.json`)

| Script                                                                  | Command                                                                          | Purpose                                     |
| :---------------------------------------------------------------------- | :------------------------------------------------------------------------------- | :------------------------------------------ |
| `yarn dev`                                                              | `next dev`                                                                       | Start Next.js 16 Turbopack dev server       |
| `yarn build`                                                            | `prisma generate && cross-env NODE_OPTIONS=--max-old-space-size=4096 next build` | Production build                            |
| `yarn vercel-build`                                                     | `prisma generate && prisma migrate deploy && ... next build`                     | Vercel CI build + migrate                   |
| `yarn start`                                                            | `next start`                                                                     | Run production Next.js server               |
| `yarn type-check`                                                       | `cross-env NODE_OPTIONS=--max-old-space-size=4096 tsc --noEmit`                  | Full TypeScript verification                |
| `yarn lint` / `yarn lint:fix`                                           | `eslint .`                                                                       | ESLint 9 checks                             |
| `yarn prettier:fix`                                                     | `prettier --write .`                                                             | Format repo                                 |
| `yarn test` / `yarn test:watch`                                         | `vitest run` / `vitest`                                                          | Run Vitest unit & route tests               |
| `yarn test:e2e` / `yarn test:e2e:ui`                                    | `playwright test`                                                                | Run Playwright Chromium tests (`./e2e`)     |
| `yarn playwright:install`                                               | `playwright install --with-deps chromium`                                        | Install E2E browser                         |
| `yarn db:generate` / `db:migrate` / `db:push` / `db:studio` / `db:seed` | Prisma CLI                                                                       | Schema generation, migrations, Studio, seed |
| `yarn ai:worker`                                                        | `tsx src/workers/ai-worker.ts`                                                   | Continuous local AI worker daemon           |
| `yarn worker:email`                                                     | `tsx src/workers/email-worker.ts`                                                | Continuous local email sync daemon          |
| `yarn emails:download` / `identify-senders` / `process` / `reset`       | `tsx scripts/*.ts`                                                               | Local email debugging & batch CLI utilities |

---

## 5. GitHub Actions, Vercel Crons & Standalone Workers

- **CI (`.github/workflows/ci.yml`):** On push/PR to `main` — runs `yarn install --immutable`, `yarn prisma generate`, `yarn lint`, `yarn type-check`, `yarn test`.
- **CodeQL (`.github/workflows/codeql.yml`):** Weekly + push/PR security-extended & quality analysis on JS/TS.
- **Playwright (`.github/workflows/playwright.yml`):** Runs `./e2e` Chromium suite against local PostgreSQL + Next dev server.
- **Scheduled Production Crons:**
  - `.github/workflows/ai-worker-cron.yml`: Every 3 minutes -> `GET /api/cron/ai-worker` (`Authorization: Bearer $CRON_SECRET`).
  - `.github/workflows/email-sync-cron.yml`: Every 15 minutes -> `GET /api/cron/email-sync`.
  - `.github/workflows/broker-sync-cron.yml`: Mon–Sat `02:45 UTC` (08:15 IST) & Mon–Fri `10:30 UTC` (16:00 IST) -> `GET /api/cron/broker-sync`.
  - `vercel.json`: Daily `30 3 * * *` (03:30 UTC / 09:00 IST) -> `/api/cron/reminders`.
  - `.github/workflows/agent-briefing-cron.yml`: Daily `04:00 UTC` (08:00 Dubai GST / 09:30 IST) -> `GET /api/cron/agent-briefing` (`Authorization: Bearer $CRON_SECRET`) rotating through all 8 Life-Ops missions by day-of-year, staging agent actions & sending inbox notifications with run metrics.

---

## 6. Troubleshooting

1. **Windows `EPERM` on `prisma generate`:**
   - Error: `EPERM: operation not permitted, rename '...query_engine-windows.dll.node.tmp...' -> '...query_engine-windows.dll.node'`
   - Cause: A running `yarn dev` or `yarn start` Node process holds a lock on the Prisma Windows query engine DLL.
   - Fix: Stop the running Node server before running `yarn db:generate` / `yarn build`, or run `yarn cross-env NODE_OPTIONS=--max-old-space-size=4096 next build` when schema hasn't changed.
2. **Stale Locked AI Jobs:**
   - Run `node scripts/reset-stale-ai.mjs` or use `POST /api/admin/ai-worker` with `{"action":"recover"}`.
3. **Neon Cold Starts / Transient Connection Errors:**
   - Handled automatically via `isDatabaseUnavailableError` (`P1001`, `P1002`, `P1008`, `P1017`, `P2024`) and resilient JWT verification fallback in `src/auth.ts`.
4. **Upstox Historical Trades Limits:**
   - Upstox rejects ranges spanning multiple Indian financial years or > 3 FYs; `splitRangeIntoIndianFinancialYears` automatically slices queries per Apr 1 – Mar 31 FY window.
