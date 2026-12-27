# Vaulty — Verified REST API Catalog

> **Coverage:** All **130** route handlers (`src/app/api/**/route.ts`) verified directly from source.

## Standard Security & Conventions

- **Session Auth:** Auth.js JWT checked via `getCurrentUser()` (`401 Unauthorized` when missing).
- **CSRF Protection:** Cookie-authenticated `POST` / `PUT` / `PATCH` / `DELETE` routes validate double-submit HMAC token via `validateCSRFRequest(req)` (`403 Invalid CSRF token`).
- **Rate Limiting:** Atomic PostgreSQL `SecurityRateLimit` (`userRateLimitResponse`) with scopes defined in `src/lib/rate-limits.ts`.
- **Cron & Webhooks:** Excluded from session cookies in `src/proxy.ts`; authenticated via `CRON_SECRET` (`Bearer`), `RESEND_INBOUND_WEBHOOK_SECRET` (Svix HMAC), or `GOOGLE_DRIVE_WEBHOOK_SECRET`.

---

## 1. Auth & Dev Login

| Endpoint                  | Methods       | Auth & Guard                      | Purpose                                                                                   |
| :------------------------ | :------------ | :-------------------------------- | :---------------------------------------------------------------------------------------- |
| `/api/auth/[...nextauth]` | `GET`, `POST` | Public (Auth.js)                  | Google OAuth & Resend magic link callbacks/session handlers                               |
| `/api/dev-login`          | `GET`         | `NODE_ENV === "development"` only | Mints local JWT session cookie for `email` or `DEV_LOGIN_EMAIL` (returns `404` otherwise) |

## 2. Documents, Folders & Public Shares

| Endpoint                               | Methods                  | Auth, CSRF & Rate Limit                                               | Purpose                                                                                      |
| :------------------------------------- | :----------------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `/api/documents`                       | `GET`                    | Session                                                               | List documents with filters (`folderId`, search, tags, expiry)                               |
| `/api/documents/upload`                | `POST`                   | Session + CSRF + `documentsUpload` (30/min)                           | Multipart upload (PDF/JPG/PNG/WEBP <= `MAX_UPLOAD_SIZE`), Drive upload, optional AI queue    |
| `/api/documents/[id]`                  | `GET`, `PATCH`, `DELETE` | Session + (`PATCH`/`DELETE`: CSRF) + `checkDocumentAccess`            | Read metadata/AI analysis, rename/move/tag/expiry edit (owner only), delete doc + Drive file |
| `/api/documents/[id]/file`             | `GET`                    | Session + `checkDocumentAccess`                                       | Stream original binary from Google Drive with `Content-Type` / `Content-Disposition`         |
| `/api/documents/[id]/append-page`      | `POST`                   | Session + CSRF + `documentsAppendPage` (10/min) + Owner               | Append scanned image/PDF pages into existing PDF (`pdf-lib`) & replace on Drive              |
| `/api/documents/[id]/ai`               | `POST`                   | Session + CSRF + `documentsAi` (20/min) + Owner                       | Queue/re-run Gemini AI extraction job (`AiJob`) for a document                               |
| `/api/documents/ai/batch`              | `POST`                   | Session + CSRF + `documentsAiBatch` (10/min)                          | Queue Gemini processing across selected/unprocessed owned documents                          |
| `/api/documents/[id]/dates`            | `PUT`                    | Session + CSRF + Owner                                                | Accept/dismiss extracted dates & convert into `expiryDate` or `Reminder` rows                |
| `/api/documents/[id]/share`            | `GET`, `POST`, `DELETE`  | Session + (`POST`/`DELETE`: CSRF) + `documentsShare` (30/min) + Owner | List, create (password/expiry/maxViews), or revoke public `ShareLink`                        |
| `/api/documents/bulk`                  | `POST`                   | Session + CSRF + `documentsBulk` (10/min)                             | Bulk delete, move, or tag owned documents                                                    |
| `/api/documents/expiring`              | `GET`                    | Session                                                               | Fetch upcoming expiring and expired documents                                                |
| `/api/documents/conflicts`             | `GET`                    | Session                                                               | List owned documents stuck in `CONFLICT` storage status with latest conflict timestamps      |
| `/api/documents/[id]/resolve-conflict` | `POST`                   | Session + CSRF + Owner                                                | Resolve a Drive sync conflict by adopting the Drive version or pushing the Vaulty version    |
| `/api/folders`                         | `GET`, `POST`            | Session + (`POST`: CSRF)                                              | List owned folders (tree/flat) or create folder in DB + Google Drive                         |
| `/api/folders/templates`               | `POST`                   | Session + CSRF + `foldersTemplates` (20/min)                          | Idempotently create selected curated household starter folders in DB (lazy Drive sync)       |
| `/api/folders/[id]`                    | `GET`, `PATCH`, `DELETE` | Session + (`PATCH`/`DELETE`: CSRF) + `checkFolderAccess`              | Folder contents + children (owner or shared), rename/move, recursive delete                  |
| `/api/folders/[id]/shares`             | `POST`, `DELETE`         | Session + CSRF + Owner                                                | Grant or revoke `FolderShare` access by user/email                                           |
| `/api/share/[token]`                   | `GET`, `POST`            | Public (`ShareLink` token)                                            | Inspect share link metadata or verify share password (`POST`)                                |
| `/api/share/[token]/file`              | `GET`                    | Public (`ShareLink` token + password cookie/token)                    | Stream shared file, enforcing `isActive`, `expiresAt`, and `maxViews`                        |

## 3. Wealth Ledger, Transactions, Statements & Physical Assets

| Endpoint                                                 | Methods                  | Auth, CSRF & Rate Limit                      | Purpose                                                                                                                           |
| :------------------------------------------------------- | :----------------------- | :------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| `/api/wealth/accounts`                                   | `GET`, `POST`            | Session + (`POST`: CSRF)                     | List accounts & assets (`type` across all 20 enum values) or create account/asset (encrypting `pin`)                              |
| `/api/wealth/accounts/[id]`                              | `GET`, `PATCH`, `DELETE` | Session + (`PATCH`/`DELETE`: CSRF) + Owner   | Get account + decrypted `pin` + transactions + `holdings` + `linkedDocuments` + `reminders`, update fields/balance, or delete     |
| `/api/wealth/accounts/[id]/documents`                    | `POST`, `DELETE`         | Session + CSRF + Owner                       | Link (`checkDocumentAccess`) or unlink a `Document` to/from a `WealthAccount`                                                     |
| `/api/wealth/accounts/[id]/merge`                        | `POST`                   | Session + CSRF + Owner                       | Merge source account into target account (single-currency guard, tx deduplication, `UNNEST` balance recalc, link migration)       |
| `/api/wealth/accounts/bulk-delete`                       | `POST`                   | Session + CSRF                               | Bulk delete selected owned accounts                                                                                               |
| `/api/wealth/accounts/[id]/transactions`                 | `GET`, `POST`            | Session + (`POST`: CSRF) + Owner             | List ledger transactions or add transaction + recalculate running balances                                                        |
| `/api/wealth/accounts/[id]/transactions/[transactionId]` | `GET`, `PATCH`, `DELETE` | Session + (`PATCH`/`DELETE`: CSRF) + Owner   | Inspect, edit, or delete transaction + recalculate chronological running balances (`UNNEST`)                                      |
| `/api/wealth/statements/upload`                          | `POST`                   | Session + CSRF + `statementsUpload` (15/min) | Upload statement file (CSV/XLSX/PDF), unlock encrypted PDF locally using `PdfPasswordSettings` or supplied password, extract rows |
| `/api/wealth/statements/parse`                           | `POST`                   | Session + CSRF + `statementsParse` (15/min)  | Parse CSV or unstructured text (Gemini AI fallback) into candidate transactions                                                   |
| `/api/wealth/statements/import`                          | `POST`                   | Session + CSRF + `statementsImport` (20/min) | Deduplicate & persist selected statement transactions and recalculate balances                                                    |
| `/api/wealth/summary`                                    | `GET`                    | Session                                      | Per-currency financial net worth vs. separate physical asset summary (`calculateWealthSummary`)                                   |
| `/api/wealth/analytics`                                  | `GET`                    | Session                                      | 12-month net-worth series, 6-month spending by category, recurring-payment detection, XIRR for investment accounts (`?currency=`) |

## 4. Broker Integrations (Zerodha & Upstox)

| Endpoint                                              | Methods       | Auth, CSRF & Rate Limit                           | Purpose                                                                                         |
| :---------------------------------------------------- | :------------ | :------------------------------------------------ | :---------------------------------------------------------------------------------------------- |
| `/api/integrations/brokers`                           | `GET`, `POST` | Session + (`POST`: CSRF + `brokerConnect` 20/min) | List sanitized `BrokerConnectionDTO`s or create Zerodha/Upstox connection (AES-256-GCM secrets) |
| `/api/integrations/brokers/[connectionId]`            | `DELETE`      | Session + CSRF + Owner                            | Permanently remove broker connection & its `BrokerHolding` rows                                 |
| `/api/integrations/brokers/[connectionId]/disconnect` | `POST`        | Session + CSRF + Owner                            | Clear encrypted access token & mark `DISCONNECTED`                                              |
| `/api/integrations/brokers/[connectionId]/sync`       | `POST`        | Session + CSRF + `brokerSync` (15/min) + Owner    | Sync equity/MF holdings + trades (with FY chunking for Upstox) & update linked account balances |
| `/api/integrations/brokers/zerodha/connect`           | `GET`         | Session + `brokerConnect`                         | Redirect user to Zerodha Kite Connect login with signed 10-min OAuth `state`                    |
| `/api/integrations/brokers/zerodha/callback`          | `GET`         | Signed OAuth `state` + Session                    | Exchange `request_token` (SHA-256 checksum) -> encrypted access token + immediate initial sync  |
| `/api/integrations/brokers/upstox/connect`            | `GET`         | Session + `brokerConnect`                         | Redirect user to Upstox v2 OAuth dialog with signed `state`                                     |
| `/api/integrations/brokers/upstox/callback`           | `GET`         | Signed OAuth `state` + Session                    | Exchange auth `code` -> encrypted access token + immediate initial sync                         |
| `/api/integrations/brokers/import-csv`                | `POST`        | Session + CSRF + `brokerImport` (15/min)          | Backfill Zerodha/Upstox Console CSV trades into a linked investment account                     |

## 5. Zero-Knowledge Credentials, 2FA & Recovery

| Endpoint                                | Methods                 | Auth, CSRF & Rate Limit                                 | Purpose                                                                                                     |
| :-------------------------------------- | :---------------------- | :------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------- |
| `/api/passwords/setup`                  | `POST`                  | Session + CSRF + `passwordsSetup` (10/min)              | Initialize vault with bcrypt master password hash, salt, and `kdfIterations`                                |
| `/api/passwords/unlock`                 | `POST`                  | Session + CSRF + `passwordsUnlock` (15/min)             | Verify master password (300ms failed padding, 5-attempt lockout), return `encryptionSalt` & recovery status |
| `/api/passwords/change-master-password` | `POST`                  | Session + CSRF + `passwordsChangeMaster` (10/min)       | Verify current master password, re-hash new password, rotate salt/ciphertexts & lock keys                   |
| `/api/passwords/app`                    | `GET`, `POST`           | Session + (`POST`: CSRF)                                | List encrypted `AppCredential` envelopes (with `totpSecret`) or add new ciphertext entry                    |
| `/api/passwords/app/[id]`               | `PUT`, `DELETE`         | Session + CSRF + `getVaultAccess`                       | Update or delete app credential / TOTP envelope                                                             |
| `/api/passwords/bank`                   | `GET`, `POST`           | Session + (`POST`: CSRF)                                | List encrypted `BankCredential` envelopes or add new entry                                                  |
| `/api/passwords/bank/[id]`              | `PUT`, `DELETE`         | Session + CSRF + `getVaultAccess`                       | Update or delete bank credential envelope                                                                   |
| `/api/passwords/recovery/setup`         | `POST`                  | Session + CSRF + `passwordsRecoverySetup` (10/min)      | Save offline recovery wrapped KEK + hashed security question answers                                        |
| `/api/passwords/recovery/verify`        | `GET`, `POST`           | Reset token or Session + security limiter               | Verify security question answers via `verifyRecoveryAnswer` (`timingSafeEqual`) & return recovery metadata  |
| `/api/passwords/recovery/rekey`         | `POST`                  | Reset token or Session                                  | Complete vault re-keying after offline recovery key unwrap                                                  |
| `/api/passwords/reset/request`          | `POST`                  | Session + CSRF + rate limit                             | Email SHA-256-backed vault recovery reset token via Resend                                                  |
| `/api/passwords/reset/confirm`          | `POST`                  | Session/Token + CSRF + `passwordsResetConfirm` (10/min) | Confirm vault password reset                                                                                |
| `/api/passwords/audit`                  | `POST`                  | Session + CSRF                                          | Record vault client audit events (`PasswordAuditLog`)                                                       |
| `/api/passwords/vaults/shared`          | `GET`                   | Session                                                 | List direct `VaultShare` vaults shared with user                                                            |
| `/api/passwords/vaults/[id]/share`      | `GET`, `POST`, `DELETE` | Session + (`POST`/`DELETE`: CSRF)                       | Manage direct `VaultShare` permissions (`READ_ONLY` / `FULL_ACCESS`)                                        |

## 6. Notes, Reminders, Notifications, Chat & Search

| Endpoint                         | Methods                          | Auth, CSRF & Rate Limit                            | Purpose                                                                                                                           |
| :------------------------------- | :------------------------------- | :------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| `/api/notes`                     | `GET`, `POST`                    | Session + (`POST`: CSRF)                           | List owned notes (filtering archived/pinned) or create `NotePage`                                                                 |
| `/api/notes/[id]`                | `GET`, `PATCH`, `DELETE`         | Session + (`PATCH`/`DELETE`: CSRF) + Owner         | Read, update title/markdown/todos/pin/archive/color, or delete note                                                               |
| `/api/notes/[id]/images`         | `POST`, `DELETE`                 | Session + CSRF + `notesImages` (30/min) + Owner    | Attach/remove note images (`Json` storage on `NotePage`)                                                                          |
| `/api/reminders`                 | `GET`, `POST`, `PATCH`, `DELETE` | Session + (`POST`/`PATCH`/`DELETE`: CSRF)          | CRUD recurring reminders + combined calendar events feed                                                                          |
| `/api/notifications`             | `GET`, `PATCH`                   | Session + (`PATCH`: CSRF)                          | Fetch inbox notifications + unread count; mark single or all read                                                                 |
| `/api/push/subscription`         | `GET`, `POST`, `DELETE`          | Session + (`POST`/`DELETE`: CSRF)                  | Return VAPID public key/status; register (HTTPS-validated) or remove encrypted `PushSubscription`                                 |
| `/api/chat`                      | `POST`                           | Session + CSRF + `agentChat` (30/min)              | Multi-tool autonomous Vaulty Agent (supports `stream: true` SSE & JSON) with cross-module read tools & Confirm-to-Execute actions |
| `/api/chat/[sessionId]/messages` | `GET`                            | Session + Owner                                    | Load message history + hydrated `AgentRun` tool steps & `AgentAction` cards for a `ChatSession`                                   |
| `/api/agent/missions`            | `GET`, `POST`, `PATCH`           | Session + (`POST`/`PATCH`: CSRF) + `agentMissions` | Fetch recent runs/pending approvals, trigger 4 proactive Life-Ops missions, or toggle `agentAutoApproveLowRisk`                   |
| `/api/agent/actions/[id]`        | `POST`                           | Session + CSRF + `agentActions` (30/min)           | Approve (`executeAgentActionRecord`) or reject (`rejectAgentActionRecord`) a staged `AgentAction`                                 |
| `/api/agent/mcp-tokens`          | `GET`, `POST`                    | Session + (`POST`: CSRF) + `mcpTokenManage`        | List sanitized `McpToken` records or create SHA-256 hashed scoped Bearer token (plaintext returned once)                          |
| `/api/agent/mcp-tokens/[id]`     | `DELETE`                         | Session + CSRF + `mcpTokenManage` + Owner          | Immediately revoke an external MCP token (`revokedAt`) and record `MCP_TOKEN_REVOKE` audit log                                    |
| `/api/mcp`                       | `POST`, `GET`, `DELETE`          | `Bearer vlt_mcp_...` + `mcpApi` (60/min)           | Streamable HTTP MCP (JSON-RPC 2.0) server exposing scope-filtered tools & resources (`initialize`, `tools/*`, `resources/*`)      |
| `/api/search`                    | `GET`                            | Session + `search` (60/min)                        | Full structured vault search across modules                                                                                       |
| `/api/search/omni`               | `GET`                            | Session + `searchOmni` (120/min)                   | Fast omnibox search across documents, folders, notes, wealth accounts/transactions, credentials, and reminders (`Ctrl + K`)       |

## 7. Email Sync, Google Drive & Inbound Webhooks

| Endpoint                                    | Methods        | Auth & Guard                                     | Purpose                                                                                                                 |
| :------------------------------------------ | :------------- | :----------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| `/api/integrations/google-drive/connect`    | `GET`          | Session                                          | Initiate Drive OAuth (`drive.file` + `drive.readonly`)                                                                  |
| `/api/integrations/google-drive/callback`   | `GET`          | OAuth `state` + Session                          | Exchange Drive tokens, encrypt refresh token, provision `Vaulty/` folders                                               |
| `/api/integrations/google-drive/status`     | `GET`          | Session                                          | Check Drive connection status & folder health                                                                           |
| `/api/integrations/google-drive/sync`       | `POST`         | Session + CSRF                                   | Run Drive `changes.list` incremental metadata sync                                                                      |
| `/api/integrations/google-drive/disconnect` | `DELETE`       | Session + CSRF                                   | Revoke tokens with Google & mark Drive `DISCONNECTED`                                                                   |
| `/api/integrations/google-drive/webhook`    | `GET`, `POST`  | `GOOGLE_DRIVE_WEBHOOK_SECRET`                    | Handle Drive push channel verification & incremental sync notifications                                                 |
| `/api/integrations/gmail/connect`           | `GET`          | Session                                          | Initiate `gmail.readonly` OAuth                                                                                         |
| `/api/integrations/gmail/callback`          | `GET`          | OAuth `state` + Session                          | Save encrypted Gmail refresh token                                                                                      |
| `/api/integrations/gmail/status`            | `GET`          | Session                                          | Read Gmail connection state & last sync metrics                                                                         |
| `/api/integrations/gmail/sync`              | `POST`         | Session + CSRF                                   | Scan Gmail messages & PDF attachments for transactions/docs/reminders                                                   |
| `/api/integrations/gmail/disconnect`        | `POST`         | Session + CSRF                                   | Revoke/disconnect Gmail integration                                                                                     |
| `/api/integrations/gmail/imports`           | `GET`, `PATCH` | Session + (`PATCH`: CSRF)                        | List/filter transaction email candidates or dismiss/reassign accounts                                                   |
| `/api/integrations/gmail/imports/commit`    | `POST`         | Session + CSRF                                   | Commit selected `EmailTransactionImport` rows into `WealthTransaction`s                                                 |
| `/api/integrations/outlook/connect`         | `GET`          | Session                                          | Initiate Microsoft Graph `Mail.Read` consumer OAuth                                                                     |
| `/api/integrations/outlook/callback`        | `GET`          | OAuth `state` + Session                          | Save encrypted Outlook refresh token                                                                                    |
| `/api/integrations/outlook/status`          | `GET`          | Session                                          | Read Outlook connection state                                                                                           |
| `/api/integrations/outlook/sync`            | `POST`         | Session + CSRF                                   | Scan Outlook inbox messages & PDFs                                                                                      |
| `/api/integrations/outlook/disconnect`      | `POST`         | Session + CSRF                                   | Disconnect Outlook integration                                                                                          |
| `/api/integrations/email/documents`         | `GET`, `PATCH` | Session + (`PATCH`: CSRF)                        | List/update discovered `EmailDocumentImport` candidates                                                                 |
| `/api/integrations/email/documents/import`  | `POST`         | Session + CSRF                                   | Upload staged/fetched email attachment into Drive + `Document` + optional AI                                            |
| `/api/integrations/email/documents/dismiss` | `POST`         | Session + CSRF                                   | Dismiss discovered document candidates                                                                                  |
| `/api/integrations/email/reminders`         | `GET`, `PATCH` | Session + (`PATCH`: CSRF)                        | List/edit discovered `EmailReminderImport` candidates                                                                   |
| `/api/integrations/email/reminders/import`  | `POST`         | Session + CSRF                                   | Promote discovered email reminder to `Reminder`                                                                         |
| `/api/integrations/email/reminders/dismiss` | `POST`         | Session + CSRF                                   | Dismiss discovered reminder candidates                                                                                  |
| `/api/webhooks/resend/inbound`              | `POST`         | Svix signature (`RESEND_INBOUND_WEBHOOK_SECRET`) | Receive forwarded emails (`email.received`), match recipient token/slug & sender allowlist, stage attachments & extract |

## 8. Family Sharing

| Endpoint                                     | Methods           | Auth & Guard                                            | Purpose                                                                                         |
| :------------------------------------------- | :---------------- | :------------------------------------------------------ | :---------------------------------------------------------------------------------------------- |
| `/api/family`                                | `GET`             | Session                                                 | List owned `FamilyMembership`s, joined memberships, and sent/received invitations               |
| `/api/family/invitations`                    | `POST`            | Session + CSRF + family rate limit                      | Send/create family invitation with module toggles (`shareDocuments`..`shareNotes`) & email link |
| `/api/family/invitations/[id]`               | `PATCH`, `DELETE` | Session + CSRF + Owner                                  | Update invitation permissions or revoke pending invite                                          |
| `/api/family/invitations/[id]/resend`        | `POST`            | Session + CSRF + Owner                                  | Extend expiry & resend invitation email                                                         |
| `/api/family/invitations/accept`             | `POST`            | Session + CSRF                                          | Accept invitation token -> create `FamilyMembership`                                            |
| `/api/family/invitations/reject`             | `POST`            | Session + CSRF                                          | Reject pending invitation                                                                       |
| `/api/family/members/[id]`                   | `PATCH`, `DELETE` | Session + CSRF + Owner                                  | Toggle shared module flags or remove family member immediately                                  |
| `/api/family/documents`                      | `GET`             | Session + `checkFamilyModuleAccess(..., "documents")`   | Read-only documents/folders shared via family memberships                                       |
| `/api/family/wealth`                         | `GET`             | Session + `checkFamilyModuleAccess(..., "wealth")`      | Read-only family wealth accounts & summaries                                                    |
| `/api/family/notes`                          | `GET`             | Session + `checkFamilyModuleAccess(..., "notes")`       | Read-only non-archived family notes                                                             |
| `/api/family/credentials`                    | `GET`             | Session + `checkFamilyModuleAccess(..., "credentials")` | Fetch owner encrypted credential envelopes + wrapped KEK for member decryption                  |
| `/api/family/credentials/key`                | `GET`, `POST`     | Session + (`POST`: CSRF)                                | Inspect user RSA public/encrypted private key status or register/rotate RSA-OAEP keypair        |
| `/api/family/credentials/key/[membershipId]` | `POST`, `DELETE`  | Session + CSRF + Owner                                  | Store/delete member-wrapped vault KEK (`FamilyCredentialKey`)                                   |

## 9. User Account, Settings, Admin & Cron

| Endpoint                      | Methods                 | Auth & Guard                                     | Purpose                                                                                                                                                     |
| :---------------------------- | :---------------------- | :----------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/user/settings`          | `PATCH`                 | Session + CSRF                                   | Update user display/notification preferences (`reminderEmailsEnabled`, `reminderInAppEnabled`, `pushNotificationsEnabled`)                                  |
| `/api/user/stats`             | `GET`                   | Session                                          | Return vault entity counts for dashboard/settings                                                                                                           |
| `/api/user/audit-logs`        | `GET`                   | Session                                          | List paginated recent user `AuditLog` entries                                                                                                               |
| `/api/user/onboarding`        | `GET`, `POST`           | Session + (`POST`: CSRF)                         | Read/set `User.onboardingCompletedAt` first-run wizard completion flag (`{ completed: boolean }`)                                                           |
| `/api/user/app-lock`          | `GET`, `POST`, `DELETE` | Session + (`POST`/`DELETE`: CSRF)                | Fetch/save/clear cross-device `appLockPinHash` status & `appLockWrappedKey`                                                                                 |
| `/api/user/app-lock/verify`   | `POST`                  | Session + CSRF + `appLockVerify` (15/min)        | Verify cross-device App Lock PIN hash via `timingSafeEqual` and return `appLockWrappedKey` on match                                                         |
| `/api/user/sessions/revoke`   | `POST`                  | Session + CSRF                                   | Increment `User.sessionVersion` to invalidate all active sessions across devices                                                                            |
| `/api/user/takeout`           | `GET`                   | Session + `userTakeout` (5/hr)                   | Stream client ZIP export (profile, CSV ledgers & broker holdings, encrypted credentials, notes JSON/MD, docs metadata, up to 50 originals capped at 200 MB) |
| `/api/user/drive-docs`        | `DELETE`                | Session + CSRF                                   | Delete Vaulty-managed AI/doc files on Google Drive                                                                                                          |
| `/api/user/account`           | `DELETE`                | Session + CSRF                                   | Permanently delete user account (cascading all DB records)                                                                                                  |
| `/api/users/search`           | `GET`                   | Session                                          | Email prefix search for direct folder/vault sharing autocomplete                                                                                            |
| `/api/settings/inbound-email` | `GET`, `PATCH`          | Session + (`PATCH`: CSRF)                        | Read/update custom `inboundEmailSlug`, toggle `inboundEmailEnabled`, manage `inboundAllowedSenders`                                                         |
| `/api/settings/pdf-passwords` | `GET`, `PUT`            | Session + (`PUT`: CSRF)                          | Read masked PDF password settings or encrypt/persist personal fields & institution templates                                                                |
| `/api/cron/ai-worker`         | `GET`, `POST`           | Bearer `CRON_SECRET` (`timingSafeEqual`)         | Process queued Gemini AI jobs (`batchSize` 1–10)                                                                                                            |
| `/api/cron/broker-sync`       | `GET`, `POST`           | Bearer `CRON_SECRET` (`timingSafeEqual`)         | Sync active Zerodha/Upstox connections & notify on expired daily tokens                                                                                     |
| `/api/cron/email-sync`        | `GET`, `POST`           | Bearer `CRON_SECRET` (`timingSafeEqual`)         | Sync active Gmail & Outlook connections                                                                                                                     |
| `/api/cron/reminders`         | `GET`                   | Bearer `CRON_SECRET` (`timingSafeEqual`)         | Daily sweep dispatching reminder, credit due, and expiry notifications (`In-App`, `Email`, `Web Push`)                                                      |
| `/api/cron/agent-briefing`    | `GET`                   | Bearer `CRON_SECRET` (`timingSafeEqual`)         | Scheduled proactive `life_admin_audit` sweep staging agent actions & creating inbox briefing notifications                                                  |
| `/api/admin/ai-worker`        | `GET`, `POST`           | Session + `isConfiguredAdmin` (+ CSRF on `POST`) | Admin worker controls (`stop`, `recover`, `process`, `stats`)                                                                                               |
| `/api/admin/cleanup-ai`       | `POST`                  | Session + `isConfiguredAdmin` + CSRF             | Admin reset of `AiProcessing` rows and cancelation of active/failed `AiJob`s                                                                                |
