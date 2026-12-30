# Vaulty — Environment & Configuration

Startup validation runs via `src/instrumentation.ts` -> `validateEnvironment()` (`src/lib/env-validation.ts`). Missing hard requirements throw in production (`NODE_ENV === "production"`) and log warnings in development.

---

## Environment Variables (`.env.example` & `src/lib/env-validation.ts`)

### Hard Requirements (Production Throws If Missing/Invalid)

| Variable       | Requirement                       | Purpose                                       |
| :------------- | :-------------------------------- | :-------------------------------------------- |
| `DATABASE_URL` | Non-empty PostgreSQL URL          | Primary Prisma datasource                     |
| `AUTH_SECRET`  | >= `MIN_SECRET_LENGTH` (32 chars) | Auth.js JWT signing & fallback encryption key |
| `CSRF_SECRET`  | >= 32 chars                       | HMAC-SHA256 signing for `csrf-token`          |

### Core Auth, Email & Operations

| Variable                                                | Purpose                                                                    |
| :------------------------------------------------------ | :------------------------------------------------------------------------- |
| `NEXTAUTH_URL` / `VERCEL_URL`                           | Canonical origin for OAuth callbacks & Secure cookies                      |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`              | Google OAuth sign-in, Google Drive, and Gmail                              |
| `RESEND_API_KEY`, `EMAIL_FROM`                          | Magic-link sign-in & transactional emails                                  |
| `RESEND_INBOUND_WEBHOOK_SECRET`, `INBOUND_EMAIL_DOMAIN` | Svix verification & inbound forwarding alias                               |
| `CRON_SECRET` (>= 32 chars)                             | Bearer auth for `/api/cron/*`                                              |
| `GOOGLE_DRIVE_WEBHOOK_SECRET` (>= 32 chars)             | Drive push notification verification                                       |
| `ADMIN_EMAILS`                                          | Comma-separated emails allowed on `/api/admin/*` (fails closed when empty) |
| `DEV_LOGIN_EMAIL`                                       | Local-only `/api/dev-login` user (`NODE_ENV === "development"`)            |

### AI, Storage, Brokers, Push & Workers

| Variable                                                                                                        | Purpose                                                                                            |
| :-------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`                                                      | Rotating Gemini API keys (30s cooldown on `429`)                                                   |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_EMBEDDING_MODEL`                                               | Model overrides (defaults: `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `text-embedding-004`) |
| `MAX_UPLOAD_SIZE`                                                                                               | Max upload bytes (default `52428800` = 50 MB)                                                      |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID`                                         | Outlook Graph OAuth (`consumers` default)                                                          |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `WEB_PUSH_SUBJECT`                                         | Web Push VAPID notifications                                                                       |
| `PDF_PASSWORD_SETTINGS_SECRET`, `WEALTH_PIN_SECRET`, `BROKER_TOKEN_SECRET`                                      | Optional dedicated 32+ char keys for domain-separated encryption                                   |
| `ZERODHA_API_BASE_URL`, `ZERODHA_LOGIN_URL`, `UPSTOX_API_BASE_URL`, `UPSTOX_LOGIN_URL`, `BROKER_HTTP_PROXY_URL` | Broker endpoints & optional HTTP proxy                                                             |
| `AI_WORKER_BATCH_SIZE`, `AI_WORKER_BATCH_INTERVAL_MS`, `AI_WORKER_ID`, `EMAIL_WORKER_POLL_INTERVAL_MS`          | Standalone worker tuning                                                                           |
| `VAULTY_SYNC_DEBUG`                                                                                             | Set `"true"` for verbose Drive sync tracing                                                        |
| `RATE_LIMIT_<SCOPE>_LIMIT`, `RATE_LIMIT_<SCOPE>_WINDOW_MS`                                                      | Dynamic per-scope overrides for `RATE_LIMITS`                                                      |
| `LOCAL_USER_*` (`FIRST_NAME`, `LAST_NAME`, `PAN`, `MOBILE`, `DOB`)                                              | Local `yarn emails:process` script only                                                            |

---

## Security Headers (`next.config.ts`) & Shared Constants (`src/lib/constants.ts`)

- **`next.config.ts`:** Sets `poweredByHeader: false`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`, `X-DNS-Prefetch-Control: on`, and strict `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `upgrade-insecure-requests` in prod).
- **`src/lib/constants.ts`:** Centralizes crypto parameters, `GEMINI_*` defaults, OAuth scopes, `REMINDER_OFFSETS`, `WEALTH_*` / `PHYSICAL_ASSET_TYPES`, `MAX_UPLOAD_FOLDER_DEPTH` (20), `MULTIPART_OVERHEAD_ALLOWANCE_BYTES` (1 MB), `MAX_NOTE_IMAGE_DATA_URL_CHARS` (`7_500_000`), and `TRANSIENT_DB_ERROR_CODES`.
