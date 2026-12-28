# Vaulty — Security & Cryptography Architecture

Vaulty combines a **zero-knowledge client-side credential vault** with **server-side defense-in-depth encryption** for OAuth tokens, broker keys, push secrets, and reusable statement decryption templates.

---

## 1. Zero-Knowledge Credential Vault (Client-Side Crypto)

The server never receives a user's plaintext master password encryption key or plaintext passwords/PINs/TOTP secrets stored inside `AppCredential` and `BankCredential`.

### 1.1 Envelope Encryption (`src/lib/envelope-crypto.ts`, `src/lib/constants.ts`)

- **KEK (Key Encryption Key):** Derived in the browser via Web Crypto `PBKDF2-HMAC-SHA256` from the master password + per-user random `16`-byte salt (`SALT_LENGTH = 16`).
- **Iteration Bounds (`src/lib/constants.ts`):**
  - `CURRENT_PBKDF2_ITERATIONS = 600_000` (enforced floor on derivation in `deriveKEK`).
  - `MAX_PBKDF2_ITERATIONS = 2_000_000` (upper DoS cap accepted from vault metadata).
- **DEK (Data Encryption Key):** Each encrypted payload gets a fresh random `256`-bit `AES-GCM` DEK with a fresh `12`-byte IV (`IV_LENGTH = 12`). The DEK itself is wrapped with the user's KEK (`wrapDEK`).
- **Versioned JSON Envelope (`EncryptionEnvelope`, `ENCRYPTION_VERSION = 2`):**
  ```json
  {
    "version": 2,
    "kdfIterations": 600000,
    "kekSalt": "<base64>",
    "encryptedDEK": "<base64>",
    "dekIV": "<base64>",
    "encryptedData": "<base64>",
    "dataIV": "<base64>"
  }
  ```
- **Session Lifecycle (`src/lib/password-context.tsx`):**
  - `PasswordVaultProvider` holds the unlocked `CryptoKey`, `vaultSalt`, and session state in React memory + tab-scoped `sessionStorage` (`vaulty_session_vault_key` JWK export) — never `localStorage` in plaintext.
  - Signing out or locking the vault calls `clearMemoryVault()`.

### 1.2 Master Password Verification & Lockout (`src/lib/server-crypto.ts`, `src/app/api/passwords/unlock/route.ts`)

- Master passwords are hashed server-side using `bcryptjs` with `BCRYPT_ROUNDS = 12` (`hashMasterPassword`).
- Failed password verifications pad response duration to at least `FAILED_VERIFY_MIN_DURATION_MS = 300ms` to dampen timing oracles.
- Length & complexity constraints: `/api/passwords/setup` enforces `z.string().min(8).max(256)` on `masterPassword`, while `validateMasterPassword()` (`src/lib/crypto.ts`) requires >= 8 chars with uppercase, lowercase, digit, and special character.
- Lockout protection: `MAX_FAILED_ATTEMPTS = 5` consecutive failures trigger `lockedUntil` (`LOCK_DURATION_MINUTES = 15`) **plus** PostgreSQL rate limiting (`RATE_LIMITS.passwordsUnlock` = 15 attempts/min per user).

### 1.3 Live 2FA Authenticator (`src/lib/totp.ts`)

- Zero-dependency RFC 6238 TOTP & Base32 (`base32Decode`) implemented purely over Web Crypto (`HMAC-SHA1` default, supports `SHA256`/`SHA512`, configurable digits/period from `otpauth://` URIs).
- `totpSecret` fields on `AppCredential` are encrypted client-side with the same AES-256-GCM envelope before upload.

---

## 2. Cross-Device App Lock & Convenience Unlock

Implemented in `src/components/app-lock/AppLockProvider.tsx`, `src/components/app-lock/AppLockScreen.tsx`, `src/lib/key-wrap.ts`, and `/api/user/app-lock`.

- **Inactivity Auto-Lock:** `INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000` (5 minutes) in `src/components/app-lock/AppLockProvider.tsx` across mouse/keyboard/visibility events.
- **4-Digit PIN & WebAuthn Passkeys:**
  - Server persists `PasswordVault.appLockPinHash` (bcrypt/PBKDF2 verified state via `/api/user/app-lock`) and `appLockWrappedKey` (`v2:<saltB64>:<ivB64>:<wrappedJwkB64>` AES-GCM key wrapped with a `600,000`-iteration PBKDF2 key derived from the secret) so switching devices restores convenience unlock without storing the master password.
  - Passkeys use standard browser `navigator.credentials.create` / `get` (`ES256` alg `-7` / `RS256` alg `-257`) with local WebAuthn credential ID state (`PASSKEY_STORAGE_KEY = "vaulty_app_lock_passkey_id"`).
  - Unwrapped keys retain `["encrypt", "decrypt"]` Web Crypto usages (`KEY_UNWRAP_USAGES` in `src/lib/constants.ts`) so users can unlock and immediately decrypt credentials.

---

## 3. Offline Vault Recovery & Reset

Implemented across `src/lib/key-recovery.ts` (browser-safe), `src/lib/key-recovery-verify.ts` (server-only), and `/api/passwords/recovery/*` + `/api/passwords/reset/*`:

- **Offline Recovery Key:** `generateRecoveryKey(kek)` creates a random 32-byte hex recovery key (with RFC 4122 UUID `keyId`), derives a 256-bit AES-GCM wrapping key via `600,000`-iteration PBKDF2, and exports + wraps the vault KEK (`recoveryEncryptedKEK`, `recoverySalt`, `recoveryIv`).
- **Security Questions:** `hashRecoveryAnswer` normalizes answers (`NFKC`, trimmed, lowercased) and hashes them with per-answer 16-byte random salt + `600,000`-iteration PBKDF2 (`pbkdf2:<rounds>:<saltHex>:<hashHex>`).
- **Server Verification Separation:** `verifyRecoveryAnswer` (`src/lib/key-recovery-verify.ts`) validates bounds (`600,000` to `2,000,000` rounds) and compares hex digests using Node `timingSafeEqual` without pulling `node:crypto` into client bundles.
- **Email Reset Token:** `generateResetToken()` produces 32 random bytes; only its SHA-256 hex digest (`hashResetToken`) is stored in `PasswordVault.resetToken` alongside `resetTokenExpires`.

---

## 4. End-to-End Encrypted Family Credential Sharing

Implemented in `src/lib/family-crypto.ts`, `FamilyKeyManager`, and `/api/family/credentials/*`:

1. Every vault user generates an `RSA-OAEP` (`2048`-bit, `SHA-256`) keypair client-side (`generateFamilyKeyPair`).
2. The SPKI public key (`familyPublicKey`) is uploaded to `PasswordVault`.
3. The PKCS#8 private key (`familyEncryptedPrivateKey` + `familyPrivateKeyIv`) is encrypted client-side with the user's AES-256-GCM vault KEK before saving on the server.
4. When sharing credentials with a family member (`FamilyMembership.shareCredentials = true`), the owner exports their raw vault KEK and wraps it with the member's `familyPublicKey` (`wrapVaultKeyForPublicKey`), storing `wrappedKey` in `FamilyCredentialKey`.
5. The family member decrypts their own private key using their own vault KEK (`decryptFamilyPrivateKey`), unwraps the owner's KEK (`unwrapVaultKeyWithPrivateKey`), and decrypts shared credentials read-only in the browser (`/planning-sharing/family/[ownerId]/credentials` or `/planning-sharing/family/credentials`).
6. Calling `rotateFamilyKeyPair` (e.g., on master password change) prompts owners to re-wrap keys on their next vault visit (`syncOwnedFamilyCredentialKeys`).

---

## 5. Server-Side Encryption at Rest (External Secrets & Tokens)

Every external OAuth token and reusable secret stored in PostgreSQL uses **AES-256-GCM with 12-byte random IV and domain-separated SHA-256 derived 256-bit keys**:

| Secret Type                                    | Crypto Module                                        | Key Secret Resolution                                                                             | Wire Format              |
| :--------------------------------------------- | :--------------------------------------------------- | :------------------------------------------------------------------------------------------------ | :----------------------- |
| **Google Drive refresh token**                 | `src/lib/google-drive/oauth.ts`                      | `HMAC`/`AUTH_SECRET` via `getStateSecret()` (`vaulty:drive-refresh-token:v1:...`)                 | `v1.<iv>.<tag>.<ct>`     |
| **Gmail & Outlook refresh tokens**             | `src/lib/gmail/oauth.ts`, `src/lib/outlook/oauth.ts` | `OAUTH_STATE_SECRET` / `AUTH_SECRET`                                                              | `v1.<iv>.<tag>.<ct>`     |
| **Zerodha / Upstox API keys, secrets, tokens** | `src/lib/broker/crypto.ts`                           | `BROKER_TOKEN_SECRET` \|\| `AUTH_SECRET` (`vaulty:broker-token:v1:...`)                           | `v1.<iv>.<tag>.<ct>`     |
| **Wealth account PINs (Gift Card / Voucher)**  | `src/lib/server-crypto.ts`                           | `WEALTH_PIN_SECRET` \|\| `AUTH_SECRET` (`vaulty:wealth-pin:v1:...`)                               | `enc:v1:<iv>:<tag>:<ct>` |
| **PDF statement password templates**           | `src/lib/pdf-passwords.ts`                           | `PDF_PASSWORD_SETTINGS_SECRET` \|\| `AUTH_SECRET` (HKDF-SHA256 `vaulty:pdf-password-settings:v1`) | `v1.<iv>.<tag>.<ct>`     |
| **Web Push `p256dh` & `auth` keys**            | `src/lib/web-push.ts`                                | `AUTH_SECRET` (`vaulty:web-push-subscription:v1:...`)                                             | `enc:v1:<iv>:<tag>:<ct>` |

Additionally, **local password-protected PDF statement unlocking** runs strictly in-process (`src/lib/statement-parser.ts`, `pdfjs-dist` + `qpdf`/password candidates) without sending passwords to external AI services, and personal tokens are masked (`••••XX`) before returning settings to the UI (`maskPdfPersonalValues`).

---

## 6. Request Gate, Session Validation, CSRF & Headers

### 6.1 Middleware Gate (`src/proxy.ts`)

- Runs on all non-static paths.
- Verifies Auth.js JWT (`req.auth`). Unauthenticated API calls return `401`; page requests redirect to `/auth/signin?callbackUrl=...`.
- Checks `validateSessionVersion` against `User.sessionVersion` (cached up to 1 second per instance to coalesce duplicate per-request checks without leaving revoked sessions active across instances; revoking sessions calls `invalidateUserSessions` to increment `sessionVersion` and clear the local cache).
- Mints and validates an HMAC-SHA256 signed `csrf-token` cookie (1-hour TTL, `sameSite: "lax"`, `httpOnly: false`, `secure: prod`).

### 6.2 CSRF Double-Submit & Origin Validation (`src/lib/csrf.ts`)

- Cookie format: `<64-hex-nonce>:<13-digit-ts>:<64-hex-hmac-sha256>`.
- Production requires `CSRF_SECRET` (>= 32 chars); development may fall back to `AUTH_SECRET` (>= 32 chars), failing loudly if absent.
- `validateCSRFRequest(request)` verifies both the `x-csrf-token` header and the `csrf-token` cookie via `timingSafeEqual` and ensures equality.
- `validateOrigin(request)` ensures `Origin`/`Referer` matches `NEXTAUTH_URL` / `VERCEL_URL` when checked.

### 6.3 HTTP Security Headers & CSP (`next.config.ts`)

- `poweredByHeader: false`
- `Strict-Transport-Security`: `max-age=63072000; includeSubDomains; preload`
- `X-Frame-Options: DENY` and `frame-ancestors 'none'`
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`: `camera=(self), microphone=(self), geolocation=()` (scoped strictly to camera document/QR scanning and Vaulty Agent voice input)
- Strict Content-Security-Policy restricting scripts, styles, fonts, images (`lh3.googleusercontent.com`, `drive.google.com`, `blob:`, `data:`), workers (`blob:`, `cdnjs.cloudflare.com`), `object-src 'none'`, `form-action` limited to `'self'`, Google OAuth, and Microsoft Login.

### 6.4 Webhooks, Crons & Admin Endpoints

- **Cron Routes (`/api/cron/*`):** Constant-time `timingSafeEqual` validation against `Bearer ${process.env.CRON_SECRET}` (enforced >= 32 chars).
- **Resend Inbound Webhook (`/api/webhooks/resend/inbound`):** Svix HMAC verification (`svix-id`, `svix-timestamp`, `svix-signature`) via `verifyResendWebhookSignature` using `RESEND_INBOUND_WEBHOOK_SECRET`, recipient resolution + optional `User.inboundAllowedSenders` whitelist, and SSRF allowlist validation (`resend.com`, `resend-attachments.com`, `amazonaws.com` HTTPS-only with no redirects) before fetching remote `download_url` attachments.
- **Google Drive Push Webhook (`/api/integrations/google-drive/webhook`):** Validates channel token (`GOOGLE_DRIVE_WEBHOOK_SECRET`, min 32 chars) and active `StorageConnection`.
- **Admin Routes (`/api/admin/*`):** Requires authenticated user whose lowercase email is listed in `ADMIN_EMAILS` (`isConfiguredAdmin`).
- **Dev Login (`/api/dev-login`):** Hard-gated by `process.env.NODE_ENV === "development"` (returns `404` otherwise).

---

## 7. Server-Side Authorization & Rate Limiting

### 7.1 Authorization Helpers

- **Folder & Document Access (`src/lib/authz.ts`):** `checkFolderAccess(userId, folderId)` checks ownership -> direct `FolderShare` -> single recursive SQL CTE query across ancestors (`WITH RECURSIVE ancestors AS ...`) -> `hasFamilyModuleAccess(userId, ownerId, "documents")`. Returns `OWNER`, `READ_ONLY`, or `NONE`.
- **Vault Share Access (`src/lib/vault-access.ts`):** Checks owner vs `VaultShare` (`READ_ONLY` or `FULL_ACCESS`, defaulting unknown values to `READ_ONLY`).
- **Family Module Access (`src/lib/family-access.ts`):** Queries `FamilyMembership` directly in PostgreSQL so membership removal or module toggle revocation takes effect immediately on the next request.
- **Public Share Links (`ShareLink`):** Scrypt password check (`hashSharePassword` / `verifySharePassword` in `src/lib/share-crypto.ts`, with `MIN_SHARE_PASSWORD_LENGTH = 8`, `MAX_SHARE_PASSWORD_LENGTH = 128`, plus letter+digit requirement in `/api/documents/[id]/share`), `isActive`, `expiresAt`, and `maxViews` enforcement (`increment` atomically).

### 7.2 PostgreSQL Atomic Rate Limiting (`src/lib/security-rate-limit.ts`, `src/lib/rate-limits.ts`)

Uses an atomic PostgreSQL `INSERT ... ON CONFLICT ("key") DO UPDATE ... RETURNING` statement on `SecurityRateLimit`, rejecting keys outside `/^[A-Za-z0-9:_-]{1,200}$/` (fail-closed). Every preset below can be overridden via `RATE_LIMIT_<SCOPE>_LIMIT` and `RATE_LIMIT_<SCOPE>_WINDOW_MS`:

| Scope Key                                         | Default Limit / Window               | Route Usage                                     |
| :------------------------------------------------ | :----------------------------------- | :---------------------------------------------- |
| `searchOmni`                                      | 120 / 60s                            | `/api/search/omni`                              |
| `search`                                          | 60 / 60s                             | `/api/search`                                   |
| `documentsUpload`                                 | 30 / 60s                             | `/api/documents/upload`                         |
| `documentsShare`                                  | 30 / 60s                             | `/api/documents/[id]/share`                     |
| `documentsAi`                                     | 20 / 60s                             | `/api/documents/[id]/ai`                        |
| `documentsAiBatch`                                | 10 / 60s                             | `/api/documents/ai/batch`                       |
| `documentsAppendPage`                             | 10 / 60s                             | `/api/documents/[id]/append-page`               |
| `documentsBulk`                                   | 10 / 60s                             | `/api/documents/bulk`                           |
| `foldersTemplates`                                | 20 / 60s                             | `/api/folders/templates`                        |
| `agentChat`                                       | 30 / 60s                             | `/api/chat`                                     |
| `agentMissions`                                   | 20 / 60s                             | `/api/agent/missions`                           |
| `agentActions`                                    | 30 / 60s                             | `/api/agent/actions/[id]`                       |
| `mcpApi`                                          | 60 / 60s                             | `/api/mcp` (per MCP token)                      |
| `mcpTokenManage`                                  | 20 / 60s                             | `/api/agent/mcp-tokens` & `[id]`                |
| `notesImages`                                     | 30 / 60s                             | `/api/notes/[id]/images`                        |
| `statementsParse`                                 | 15 / 60s                             | `/api/wealth/statements/parse`                  |
| `statementsUpload`                                | 15 / 60s                             | `/api/wealth/statements/upload`                 |
| `statementsImport`                                | 20 / 60s                             | `/api/wealth/statements/import`                 |
| `brokerConnect`                                   | 20 / 60s                             | `/api/integrations/brokers` & provider connect  |
| `brokerSync`                                      | 15 / 60s                             | `/api/integrations/brokers/[connectionId]/sync` |
| `brokerImport`                                    | 15 / 60s                             | `/api/integrations/brokers/import-csv`          |
| `userTakeout`                                     | 5 / 3600s                            | `/api/user/takeout`                             |
| `appLockVerify`                                   | 15 / 60s                             | `/api/user/app-lock/verify`                     |
| `passwordsUnlock`                                 | 15 / 60s                             | `/api/passwords/unlock`                         |
| `passwordsSetup`                                  | 10 / 60s                             | `/api/passwords/setup`                          |
| `passwordsChangeMaster`                           | 10 / 60s                             | `/api/passwords/change-master-password`         |
| `passwordsResetConfirm`                           | 10 / 60s                             | `/api/passwords/reset/confirm`                  |
| `passwordsRecoverySetup`                          | 10 / 60s                             | `/api/passwords/recovery/setup`                 |
| _Family actions (`src/lib/family-rate-limit.ts`)_ | `30` / `60s` (`FAMILY_RATE_LIMIT_*`) | Family invitation & membership endpoints        |

---

## 8. Content Validation, Export Hardening & Sandbox Isolation

- **Notes Images & Document Page Append:** Note image uploads (`/api/notes/[id]/images`) and note inline base64 payloads (`/api/notes/[id]`) explicitly block SVG MIME/signatures (`image/svg+xml`) to avoid stored SVG script execution risks; `POST /api/documents/[id]/append-page` enforces `MAX_UPLOAD_SIZE` and strict PDF/JPEG/PNG/WEBP image validation.
- **CSV Takeout Formula Neutralization (`/api/user/takeout`):** CSV cell values beginning with spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR) are neutralized with a leading apostrophe before archiving.
- **Public `/demo` Sandbox Isolation (`src/lib/demo-data.ts`, `src/lib/demo-fetch.ts`):** Operates strictly in browser memory with an ephemeral per-session AES-256-GCM `CryptoKey`, never touching PostgreSQL, real Google Drive tokens, Gemini API quotas, or user credentials.

---

## 9. AI Agent Guardrails & Zero-Knowledge Boundary

- **Credential Vault Isolation:** `AGENT_FUNCTION_DECLARATIONS` (`src/lib/agent/tools.ts`) strictly excludes `PasswordVault`, `AppCredential`, and `BankCredential`. The AI agent cannot query, decrypt, or inspect passwords, banking PINs, or TOTP seeds.
- **Per-Tool Authorization & Strict Schemas:** Every read and write tool call validates arguments via `.strict()` / typed Zod schemas and enforces server-side ownership (`ownerId === userId`) or `checkDocumentAccess` / `checkFolderAccess`.
- **Human-in-the-Loop Confirm-to-Execute:** State-changing tools (`create_reminder`, `create_note_checklist`, `create_note`, `log_transaction`, `snooze_reminder`, `tag_document`, `categorize_transaction`, `approve_email_import`) stage `AgentAction` records (`PENDING_APPROVAL`) requiring explicit user confirmation via `POST /api/agent/actions/[id]` (unless the user opts into `agentAutoApproveLowRisk` for `LOW`-risk tools only; `log_transaction` posts a real `WealthTransaction` with balance recalculation + audit log and is `MEDIUM` risk (as are `categorize_transaction` and `approve_email_import`) — `MEDIUM`/`HIGH` tools always require approval).
- **Agent Control Tools & Memory Hygiene:** `submit_plan`, `remember_fact`, and `recall_memories` are agent-internal control tools — they are not exposed through the external MCP server. `AgentMemory` entries are capped at 300 per user (oldest-first eviction), only the latest 25 are injected into the system prompt, and the prompt forbids storing secrets (passwords, PINs, tokens, recovery material); retrieved memories are treated as untrusted context alongside document/note/email text.
- **Self-Critique Verification Pass:** Responses longer than 200 characters pass through a second Gemini fact-check (`critiqueAgentDraft`) against collected tool outputs before streaming; any failure keeps the original draft (fail-safe). Deterministic fallback output skips the pass.
- **Prompt Injection Defense:** User queries are screened via `detectPromptInjection()` (`src/lib/agent/runner.ts`) and system instructions treat retrieved document, note, email text, and `AgentMemory` entries as untrusted data.
- **External MCP Server (`/api/mcp`, `src/lib/mcp/`):** Bearer tokens (`vlt_mcp_...`) are generated with 32 random bytes, stored strictly as SHA-256 hashes (`McpToken.tokenHash`), support instant revocation (`revokedAt`) and expiration (`expiresAt`), enforce per-token module scopes (`documents:read`, `wealth:read`, `reminders:read`, `notes:read`, `email:read`, `family:read`, `actions:propose`, `actions:write`), rate-limit at 60 req/min per token, audit every tool invocation (`MCP_TOOL_CALL`), and never expose credential vaults.
