# Vaulty — API Route Catalog

All **136** route handlers live under `src/app/api/`.

## Standard Boundary Rules

- **Session Auth:** `getCurrentUser()` (`src/auth.ts`), gated by `src/proxy.ts` (`sessionVersion` verified).
- **CSRF:** Cookie-authenticated mutations (`POST`, `PUT`, `PATCH`, `DELETE`) enforce `validateCSRFRequest(req)` (`src/lib/csrf.ts`); clients attach `csrfHeaders()` (`src/lib/csrf-client.ts`).
- **Rate Limiting:** Atomic PostgreSQL-backed `userRateLimitResponse()` / `consumeSecurityAttempt()` (`src/lib/security-rate-limit.ts`) with `RATE_LIMITS` presets (`src/lib/rate-limits.ts`).
- **Validation & Responses:** `readJsonRecord(req)` (`src/lib/api-validation.ts`) or `.strict()` Zod schemas; responses via `apiSuccess` / `apiError` (`src/lib/api-response.ts`).

---

## 1. Auth & User (`/api/auth`, `/api/user`, `/api/users`)

- `/api/auth/[...nextauth]` — Auth.js v5 catch-all (Google OAuth + Resend magic links)
- `GET /api/dev-login` — Development-only login bypass (`NODE_ENV === "development"`, `DEV_LOGIN_EMAIL`)
- `DELETE /api/user/account` — Delete user account and cascade data
- `PATCH /api/user/settings` — Update profile/preferences (`defaultStorageProvider`, `timezone`)
- `GET /api/user/stats` — Dashboard & Life-Admin readiness stats
- `GET, POST /api/user/onboarding` — Onboarding state & starter pack setup
- `GET, POST, DELETE /api/user/app-lock` — Configure/remove App Lock PIN & Passkey metadata
- `POST /api/user/app-lock/verify` — Verify App Lock PIN (`RATE_LIMITS.appLockVerify`)
- `GET /api/user/audit-logs` — Recent security & vault `AuditLog` entries
- `DELETE /api/user/drive-docs` — Purge Drive-synced document records
- `POST /api/user/sessions/revoke` — Increment `User.sessionVersion` to invalidate all JWTs
- `GET /api/user/takeout` — Full-vault `.zip` export (`RATE_LIMITS.userTakeout`; 50 files / 200 MB cap)
- `GET /api/users/search` — Search users for folder/family sharing

## 2. AI, Chat, Agent & MCP (`/api/chat`, `/api/agent`, `/api/mcp`)

- `POST /api/chat` — SSE streaming Gemini agent chat (`RATE_LIMITS.agentChat`)
- `/api/chat/[sessionId]/messages` — Session message history
- `GET, POST, PATCH /api/agent/missions` — List, run, and configure 8 proactive Life-Ops missions (`RATE_LIMITS.agentMissions`); GET also returns `metricsJson` rollups per run
- `GET, POST /api/agent/rules`, `PATCH, DELETE /api/agent/rules/[id]` — CRUD for `AgentRule`s (`RATE_LIMITS.agentRules`); SCHEDULED rules accept `scheduleTime`/`scheduleTimezone`/`scheduleDaysOfWeek`
- `/api/agent/actions/[id]` — Approve, reject, or execute proposed `AgentAction` (`RATE_LIMITS.agentActions`)
- `GET, POST /api/agent/mcp-tokens` — List & issue scoped `McpToken`s (`RATE_LIMITS.mcpTokenManage`)
- `/api/agent/mcp-tokens/[id]` — Revoke an `McpToken`
- `POST, GET, DELETE /api/mcp` — Streamable HTTP JSON-RPC 2.0 MCP server (Bearer `McpToken`, `RATE_LIMITS.mcpApi`)

## 3. Documents, Folders & Public Shares (`/api/documents`, `/api/folders`, `/api/share`)

- `GET /api/documents` — List/filter documents
- `POST /api/documents/upload` — Multipart upload to Drive + enqueue `AiJob` (`RATE_LIMITS.documentsUpload`, `MAX_UPLOAD_FOLDER_DEPTH = 20`)
- `POST /api/documents/bulk` — Bulk move/delete/tag (`RATE_LIMITS.documentsBulk`)
- `GET /api/documents/expiring` — Expiring documents triage
- `GET /api/documents/conflicts` — Drive sync conflicts
- `POST /api/documents/ai/batch` — Batch AI reprocessing (`RATE_LIMITS.documentsAiBatch`)
- `/api/documents/[id]` — Get, update, or delete document metadata
- `/api/documents/[id]/file` — Stream binary from StorageProvider
- `/api/documents/[id]/ai` — Trigger/read AI extraction (`RATE_LIMITS.documentsAi`)
- `/api/documents/[id]/dates` — Update extracted/expiry dates
- `/api/documents/[id]/append-page` — Merge scanned pages onto existing Drive PDF (`RATE_LIMITS.documentsAppendPage`)
- `/api/documents/[id]/resolve-conflict` — Resolve Drive sync conflict
- `/api/documents/[id]/share` — Create/manage `ShareLink` (`RATE_LIMITS.documentsShare`)
- `GET, POST /api/folders` — List & create folders
- `POST /api/folders/templates` — Apply Global/UAE/India starter pack (`RATE_LIMITS.foldersTemplates`)
- `/api/folders/[id]` — Get, rename, move, or delete folder
- `/api/folders/[id]/shares` — Manage `FolderShare` (`READ_ONLY`)
- `/api/share/[token]` — Public share metadata & password check
- `/api/share/[token]/file` — Public shared document stream (enforces expiry & `maxViews`)

## 4. Wealth, Statements & Brokers (`/api/wealth`, `/api/integrations/brokers`)

- `GET /api/wealth/summary` — Per-currency financial net worth & physical asset summary
- `GET /api/wealth/analytics` — 13-month historical analytics (`WEALTH_ANALYTICS_HISTORY_MONTHS`)
- `GET, POST /api/wealth/accounts` — List & create accounts/assets
- `POST /api/wealth/accounts/bulk-delete` — Bulk delete accounts
- `/api/wealth/accounts/[id]` — Get, update, or delete account
- `/api/wealth/accounts/[id]/merge` — Merge accounts with `externalTradeId` dedupe & `UNNEST` balance recalc
- `/api/wealth/accounts/[id]/documents` — Link/unlink documents to an account
- `/api/wealth/accounts/[id]/transactions` — List & create transactions (recalculates running balance)
- `/api/wealth/accounts/[id]/transactions/[transactionId]` — Update/delete transaction
- `POST /api/wealth/statements/upload` — Upload statement file (`RATE_LIMITS.statementsUpload`)
- `POST /api/wealth/statements/parse` — Parse CSV/XLSX/text/encrypted PDF (`RATE_LIMITS.statementsParse`)
- `POST /api/wealth/statements/import` — Commit parsed transactions (`RATE_LIMITS.statementsImport`)
- `GET, POST /api/integrations/brokers` — List & add broker connections (`RATE_LIMITS.brokerConnect`)
- `POST /api/integrations/brokers/import-csv` — Console CSV trade backfill (`RATE_LIMITS.brokerImport`)
- `/api/integrations/brokers/[connectionId]` — Manage connection
- `/api/integrations/brokers/[connectionId]/sync` — Sync holdings & trades (`RATE_LIMITS.brokerSync`)
- `/api/integrations/brokers/[connectionId]/disconnect` — Disconnect broker
- `GET /api/integrations/brokers/zerodha/{connect,callback}` — Zerodha Kite OAuth flow
- `GET /api/integrations/brokers/upstox/{connect,callback}` — Upstox OAuth flow

## 5. Credentials & Vault (`/api/passwords`)

- `POST /api/passwords/setup` — Initialize master password & KEK salt (`RATE_LIMITS.passwordsSetup`)
- `POST /api/passwords/unlock` — Verify master password & return wrapped vault key (`RATE_LIMITS.passwordsUnlock`)
- `POST /api/passwords/change-master-password` — Re-wrap DEKs with new master password (`RATE_LIMITS.passwordsChangeMaster`)
- `POST /api/passwords/audit` — Log credential audit event
- `GET, POST /api/passwords/app`, `/api/passwords/app/[id]` — CRUD for `AppCredential` envelopes
- `GET, POST /api/passwords/bank`, `/api/passwords/bank/[id]` — CRUD for `BankCredential` envelopes
- `POST /api/passwords/recovery/setup` — Store offline recovery verifier & security questions (`RATE_LIMITS.passwordsRecoverySetup`)
- `GET, POST /api/passwords/recovery/verify` — Token-gated recovery answer verification (`proxy.ts` public exception)
- `POST /api/passwords/recovery/rekey` — Token-gated vault re-encryption (`proxy.ts` public exception)
- `POST /api/passwords/reset/request` — Send master password reset link
- `POST /api/passwords/reset/confirm` — Confirm reset (`RATE_LIMITS.passwordsResetConfirm`)
- `GET /api/passwords/vaults/shared`, `/api/passwords/vaults/[id]/share` — Shared vault access

## 6. Family Sharing (`/api/family`)

- `GET /api/family` — List household memberships & invitations
- `POST /api/family/invitations` — Send family invite
- `/api/family/invitations/[id]`, `/api/family/invitations/[id]/resend` — Cancel or resend invite
- `POST /api/family/invitations/{accept,reject}` — Accept/reject invite
- `/api/family/members/[id]` — Update per-module toggles or remove member
- `GET /api/family/credentials`, `GET, POST /api/family/credentials/key`, `/api/family/credentials/key/[membershipId]` — RSA-OAEP wrapped credential keys
- `GET, POST, PATCH /api/family/emergency` — Break-glass emergency access status, request, approve/reject/revoke
- `GET /api/family/{documents,wealth,notes}` — Read-only family portal feeds

## 7. Notes, Reminders, Search, Notifications & Settings

- `GET, POST /api/notes`, `/api/notes/[id]` — Tri-mode Markdown `NotePage` CRUD
- `/api/notes/[id]/images` — Note image attachment upload (`RATE_LIMITS.notesImages`, `MAX_NOTE_IMAGE_DATA_URL_CHARS`)
- `GET, POST, PATCH, DELETE /api/reminders` — Personal & recurring reminders
- `GET, PATCH /api/notifications` — In-app notification inbox & mark-read
- `GET, POST, DELETE /api/push/subscription` — Web Push VAPID subscriptions
- `GET /api/search` (`RATE_LIMITS.search`), `GET /api/search/omni` (`RATE_LIMITS.searchOmni`) — Hybrid & omnibox search
- `GET, PATCH /api/settings/inbound-email` — Inbound forwarding alias & sender allowlist
- `GET, PUT /api/settings/pdf-passwords` — Encrypted reusable PDF password templates

## 8. Emails, Integrations, Webhooks, Cron & Admin

- `GET /api/emails`, `GET, PATCH, DELETE /api/emails/[id]`, `GET /api/emails/[id]/attachments/[attachmentId]` — Unified email inbox & attachment streaming
- `/api/integrations/google-drive/{connect,callback,disconnect,status,sync}`
- `/api/integrations/gmail/{connect,callback,disconnect,status,sync,imports,imports/commit}`
- `/api/integrations/outlook/{connect,callback,disconnect,status,sync}`
- `/api/integrations/email/{documents,documents/import,documents/dismiss,reminders,reminders/import,reminders/dismiss}`
- `POST /api/webhooks/resend/inbound` — Svix-verified inbound email ingestion
- `/api/cron/{agent-briefing,ai-worker,broker-sync,email-sync,emergency-access,reminders}` — `CRON_SECRET` Bearer endpoints
- `GET, POST /api/admin/ai-worker`, `POST /api/admin/cleanup-ai` — `ADMIN_EMAILS`-gated operations
