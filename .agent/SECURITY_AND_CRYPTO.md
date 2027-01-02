# Vaulty — Security & Cryptography

This document is the single authoritative source for authentication, authorization, encryption, CSRF, rate limiting, export hardening, and AI boundaries.

---

## 1. Zero-Knowledge Credentials Vault (`src/lib/envelope-crypto.ts`)

- **KEK Derivation:** Master password derives a `256`-bit Key Encryption Key via `PBKDF2-HMAC-SHA256` (`CURRENT_PBKDF2_ITERATIONS = 600_000`, `MAX_PBKDF2_ITERATIONS = 2_000_000`, `SALT_LENGTH = 16`, `IV_LENGTH = 12`, `KEY_LENGTH = 256`, `ENCRYPTION_VERSION = 2`).
- **Envelope Encryption:** Every `AppCredential`, `BankCredential`, and TOTP seed (`src/lib/totp.ts`, RFC 6238) gets a fresh random `256`-bit `AES-GCM` DEK exported as JWK and wrapped with the user's KEK before leaving the browser.
- **Lockout & Timing Padding (`src/lib/constants.ts`, `src/lib/server-crypto.ts`):** `BCRYPT_ROUNDS = 12`, `FAILED_VERIFY_MIN_DURATION_MS = 300`, `MAX_FAILED_ATTEMPTS = 5`, `LOCK_DURATION_MINUTES = 15`.
- **Offline Recovery (`src/lib/key-recovery.ts`, `src/lib/key-recovery-verify.ts`):** 64-character recovery key + security questions normalized and verified server-side with `timingSafeEqual`. Reset tokens use `randomBytes(32).toString("hex")` and are stored only as `sha256Hex(token)`.
- **Family Key Sharing (`src/lib/family-crypto.ts`, `src/lib/key-wrap.ts`):** RSA-OAEP keypairs wrap shared vault keys into `FamilyCredentialKey`.
- **App Lock (`src/components/app-lock/`):** 5-minute inactivity auto-lock; unlocks via 4-digit PIN (`APP_LOCK_PIN_HASH_KEY`, `APP_LOCK_WRAPPED_VAULT_KEY`) or WebAuthn Passkey (client-side convenience lock, not server-verified WebAuthn).

## 2. Server-Side Encryption (`src/lib/server-crypto.ts`)

- `encryptWealthPin()` / `decryptWealthPin()`, OAuth refresh tokens (Google Drive, Gmail, Outlook), Zerodha/Upstox broker tokens (`src/lib/broker/crypto.ts`), and `PdfPasswordSettings` are encrypted at rest with domain-separated `AES-256-GCM` keys (e.g., `sha256("vaulty:wealth-pin:v1:" + secret)` using `WEALTH_PIN_SECRET || AUTH_SECRET`, `PDF_PASSWORD_SETTINGS_SECRET || AUTH_SECRET`, `BROKER_TOKEN_SECRET`).

## 3. Server-Side Authorization (Every Endpoint)

- **Folders & Documents (`src/lib/authz.ts`):** `checkFolderAccess` / `checkDocumentAccess` check ownership -> direct `FolderShare` -> recursive SQL CTE over `Folder.parentId` (guarded by `SAFE_IDENTIFIER_PATTERN`) -> `hasFamilyModuleAccess(..., "documents")`.
- **Password Vaults (`src/lib/vault-access.ts`):** `getVaultAccess` fails closed, defaulting unknown permissions to `READ_ONLY`.
- **Family Modules (`src/lib/family-access.ts`):** `checkFamilyModuleAccess` / `hasFamilyModuleAccess` query `FamilyMembership` live so revocations apply immediately.
- **Public Share Links (`src/lib/share-crypto.ts`):** Scrypt password check (`MIN_SHARE_PASSWORD_LENGTH = 8`, `MAX_SHARE_PASSWORD_LENGTH = 128`, letter+digit requirement in `/api/documents/[id]/share`), `isActive`, `expiresAt`, and atomic `maxViews` enforcement.
- **Admin Routes (`src/lib/admin-auth.ts`):** `isConfiguredAdmin` fails closed when `ADMIN_EMAILS` is empty.
- **Cron Routes (`/api/cron/*`):** `timingSafeEqual` Bearer comparison against `CRON_SECRET` (>= 32 chars).

## 4. Session, CSRF, Webhooks & Rate Limiting

- **Session Revocation:** `src/proxy.ts` and `src/auth.ts` validate `User.sessionVersion` (`src/lib/session-validation.ts`).
- **CSRF (`src/lib/csrf.ts`, `src/lib/csrf-client.ts`):** Signed double-submit cookie (`csrf-token`) + header (`x-csrf-token`) via `HMAC-SHA256` (`CSRF_TOKEN_TTL_MS = 1 hour`, `CSRF_SECRET` >= 32 chars; fails closed in production). Cookie-authenticated mutations MUST call `validateCSRFRequest(req)`; client fetches MUST attach `csrfHeaders()`.
- **Webhooks:**
  - `/api/webhooks/resend/inbound`: Svix HMAC (`svix-id`, `svix-timestamp`, `svix-signature`) via `verifyResendWebhookSignature` (`RESEND_INBOUND_WEBHOOK_SECRET`), `inboundAllowedSenders` whitelist, and SSRF allowlist (`resend.com`, `resend-attachments.com`, `amazonaws.com`, HTTPS-only, no redirects) for `download_url`.
- **Rate Limiting (`src/lib/security-rate-limit.ts`, `src/lib/rate-limits.ts`, `src/lib/family-rate-limit.ts`):**
  - Atomic PostgreSQL `INSERT ... ON CONFLICT ("key") DO UPDATE` on `SecurityRateLimit` (rejects keys outside `SECURITY_KEY_PATTERN` `/^[A-Za-z0-9:_-]{1,200}$/`). Never use in-memory `Map` limiters.
  - `RATE_LIMITS` presets (overridable via `RATE_LIMIT_<SCOPE>_LIMIT` / `RATE_LIMIT_<SCOPE>_WINDOW_MS`): `searchOmni` (120/60s), `search` (60/60s), `documentsUpload` (30/60s), `documentsShare` (30/60s), `documentsAi` (20/60s), `documentsAiBatch` (10/60s), `documentsAppendPage` (10/60s), `documentsBulk` (10/60s), `foldersTemplates` (20/60s), `notesImages` (30/60s), `agentChat` (30/60s), `agentMissions` (20/60s), `agentActions` (30/60s), `mcpApi` (60/60s), `mcpTokenManage` (20/60s), `statementsParse` (15/60s), `statementsUpload` (15/60s), `statementsImport` (20/60s), `brokerConnect` (20/60s), `brokerSync` (15/60s), `brokerImport` (15/60s), `userTakeout` (5/3600s), `appLockVerify` (15/60s), `passwordsUnlock` (15/60s), `passwordsSetup` (10/60s), `passwordsChangeMaster` (10/60s), `passwordsResetConfirm` (10/60s), `passwordsRecoverySetup` (10/60s), plus family actions (30/60s).

## 5. Content Validation, Export Hardening & Sandbox Isolation

- **SVG Blocking:** Note image uploads (`/api/notes/[id]/images`) and inline note base64 payloads (`/api/notes/[id]`) explicitly block `image/svg+xml`.
- **CSV Formula Neutralization (`/api/user/takeout`):** CSV cells starting with `=`, `+`, `-`, `@`, tab, or CR are prefixed with `'` before archiving.
- **Public `/demo` Isolation (`src/lib/demo-data.ts`, `src/lib/demo-fetch.ts`):** Runs strictly in browser memory with an ephemeral per-session `AES-256-GCM` `CryptoKey`, never touching PostgreSQL, Drive tokens, Gemini quotas, or real credentials.

## 6. AI Agent & MCP Security Boundaries

- **Zero-Knowledge AI Isolation:** `AGENT_FUNCTION_DECLARATIONS` (`src/lib/agent/tools.ts`) strictly excludes `PasswordVault`, `AppCredential`, and `BankCredential`.
- **Confirm-to-Execute:** State-changing tools stage `AgentAction` (`PENDING_APPROVAL`) requiring confirmation via `POST /api/agent/actions/[id]`; `MEDIUM`/`HIGH` tools (e.g., `log_transaction`, `categorize_transaction`, `approve_email_import`) always require approval even if `agentAutoApproveLowRisk` is enabled.
- **Control Tools, Memory & Critique:** `submit_plan`, `remember_fact`, and `recall_memories` are agent-internal (not exposed on MCP). `AgentMemory` is capped at 300 rows/user (latest 25 injected as untrusted context). Drafts > 200 chars run through `critiqueAgentDraft` (fail-safe); user queries run through `detectPromptInjection()`.
- **External MCP (`/api/mcp`, `src/lib/mcp/`):** `vlt_mcp_...` tokens (32 random bytes, stored as SHA-256 `tokenHash`) enforce per-module scopes (`documents:read`/`documents:write`, `wealth:read`/`wealth:write`, `reminders:read`/`reminders:write`, `notes:read`/`notes:write`, `email:read`/`email:write`, `family:read`), expiry, instant revocation, `60/min` rate limiting, and `MCP_TOOL_CALL` audit logs. Module `:write` scopes authorize write tools; LOW-risk actions auto-execute while MEDIUM/HIGH still stage `PENDING_APPROVAL` cards.
