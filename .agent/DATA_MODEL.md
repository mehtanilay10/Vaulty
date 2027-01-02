# Vaulty — PostgreSQL & Prisma Data Model

PostgreSQL database managed via Prisma `6.3`: **51 models**, **27 enums**, and **16 ordered migrations** under `prisma/migrations/`.

## Migration Rules & History (`prisma/migrations/`)

Never hand-edit applied historical migrations. Modify `prisma/schema.prisma`, run `yarn db:migrate` to create an ordered SQL migration, and deploy via `prisma migrate deploy` (`vercel-build`).

| Migration                                      | Purpose                                                                                                                                       |
| :--------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261121000000_init`                          | Baseline schema (Auth.js, Drive, Docs, AI, Chat, Wealth, Passwords, Email Sync, Family, Reminders, Push, `SecurityRateLimit`)                 |
| `20261123110800_add_notes_and_totp`            | `NotePage`, `User`/`FamilyInvitation`/`FamilyMembership` `shareNotes`, `AppCredential.totpSecret`                                             |
| `20261129110000_add_wealth_maturity_amount`    | `WealthAccount.maturityAmount` (`Decimal(18, 2)`) for FD/RD/PPF maturity tracking                                                             |
| `20261129111500_default_expiry_reminder_7_0`   | Default `expiryNotifyDaysBefore` updated to `[7, 0]`                                                                                          |
| `20261130083000_consolidate_gift_card_voucher` | Consolidate `VOUCHER` usage alongside `GIFT_CARD`                                                                                             |
| `20261130085000_add_broker_integrations`       | `BrokerConnection`, `BrokerHolding`, broker enums, `WealthAccount.holdingsLastSyncedAt`, `WealthTransaction.externalTradeId` & `brokerSource` |
| `20261201083000_add_physical_asset_types`      | Extended `WealthAccountType` with `REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`                                      |
| `20261201153000_add_cross_module_links`        | `WealthAccountDocument`, `WealthTransaction.documentId`, `Reminder.documentId`, `Reminder.wealthAccountId`                                    |
| `20261201180000_share_permission_enums`        | Promoted `FolderShare.permission` (`FolderSharePermission`) & `VaultShare.permission` (`VaultSharePermission`) to enums                       |
| `20261204000000_add_user_onboarding`           | `User.onboardingCompletedAt` tracking `/onboarding` completion                                                                                |
| `20261227083000_add_ai_agent_engine`           | `AgentRun`, `AgentAction`, `DocumentEmbedding`, `User.agentAutoApproveLowRisk`, `ChatMessage.agentRunId`, agent enums                         |
| `20261227143500_add_mcp_tokens`                | `McpToken` (`tokenPrefix`, SHA-256 `tokenHash`, `scopes`, `expiresAt`, `lastUsedAt`, `lastUsedIp`, `revokedAt`)                               |
| `20261227160000_agent_plan_memory_metrics`     | `AgentRun.planSummary`/`planJson`/`metricsJson` and `AgentMemory` (`kind`, `content`, `[userId, createdAt]`)                                  |
| `20261228000000_agent_rule_schedules`          | `AgentRule.scheduleTime`/`scheduleTimezone`/`scheduleDaysOfWeek` (defensive: also creates `AgentRule`/`AgentRuleTrigger` where missing)       |
| `20261228010000_user_timezone`                 | `User.timezone` (`VARCHAR(64)`) for locale-aware agent dates and scheduled rules                                                              |
| `20261229090000_add_emergency_access_grant`    | `EmergencyAccessGrant` model & `EmergencyAccessStatus` enum for break-glass household access                                                  |

---

## Models by Domain (51 Total)

### 1. Auth, Sessions & Rate Limiting (5)

- `User`: Core identity (`email`, `sessionVersion` for JWT revocation, `onboardingCompletedAt`, `agentAutoApproveLowRisk`, `timezone`, App Lock PIN/Passkey fields, inbound email alias & `inboundAllowedSenders`).
- `Account`, `Session`, `VerificationToken`: Auth.js v5 Prisma adapter tables.
- `SecurityRateLimit`: Atomic PostgreSQL rate limiter (`key`, `attempts`, `windowStartedAt`, `blockedUntil`).

### 2. Storage, Documents, Folders & Audit (11)

- `Folder`: Self-referential folder tree (`parentId`, `ownerId`, `storageFolderId`).
- `Document`: File metadata (`folderId`, `ownerId`, `storageFileId`, `storageStatus`, `mimeType`, `expiryDate`).
- `ShareLink`: Tokenized public share (`token`, optional scrypt `passwordHash`, `expiresAt`, `maxViews`, `viewCount`, `isActive`).
- `Tag`, `DocumentTag`: Normalized tags and document-tag join table.
- `FolderShare`: Direct folder share (`folderId`, `sharedWithUserId`, `permission`: `FolderSharePermission`).
- `AiProcessing`: Extracted text, Markdown summary, interpretation, and confidence-scored dates (`status`: `AiStatus`).
- `AiJob`: Durable queue (`status`: `AiJobStatus`, `attempts`, `lockedBy`, `heartbeatAt`, `lastError`).
- `StorageConnection`: Per-user per-provider (`@@unique([userId, provider])`) Drive folders (`rootFolderId`, `docsFolderId`, `summaryFolderId`, `textFolderId`, `interpretationFolderId`), AES-256-GCM encrypted tokens, `pageToken`, and webhook watch fields (`channelId`, `channelResourceId`, `channelExpiration`).
- `SyncEvent`: Detailed `UPLOAD`/`DOWNLOAD`/`UPDATE`/`RENAME`/`MOVE`/`DELETE`/conflict log.
- `AuditLog`: General security & action log (`action`, `userId`, `documentId` nullable `onDelete: SetNull`, `folderId`, `metadata`).

### 3. Autonomous Agent & MCP (9)

- `ChatSession`, `ChatMessage`: Conversation threads (`ChatMessage.agentRunId`).
- `AgentRun`: Execution trace (`status`: `AgentRunStatus`, `planSummary`, `planJson`, `metricsJson`; indexes `[userId, createdAt]`, `[sessionId]`).
- `AgentAction`: Confirm-to-execute proposals (`toolName`, `title`, `description`, `argsJson`, `risk`: `AgentActionRisk`, `status`: `AgentActionStatus`, `resultJson`, `executedAt`; indexes `[userId, status, createdAt]`, `[runId]`).
- `AgentMemory`: Durable user memory (`kind`, `content` `@db.Text`; capped at 300 rows/user with oldest-first eviction; latest 25 injected into prompt).
- `DocumentEmbedding`: Vector embeddings (`model`, `dimensions`, `vectorJson`, `contentHash`) for hybrid cosine + keyword search.
- `McpToken`: Scoped Bearer tokens (`name`, `tokenPrefix`, unique SHA-256 `tokenHash`, `scopes`, `expiresAt`, `lastUsedAt`, `lastUsedIp`, `revokedAt`).
- `AgentRule`: Natural-language automation rules (`trigger`: `EMAIL_RECEIVED`/`DOCUMENT_UPLOADED`/`SCHEDULED`, `filterKeyword`, `scheduleTime`/`scheduleTimezone`/`scheduleDaysOfWeek`, `lastTriggeredAt`, `triggerCount`).
- `EmergencyAccessGrant`: Break-glass household access (`status`: `EmergencyAccessStatus`, `waitingPeriodDays`, per-module `grant*` flags, `requestedAt`/`unlocksAt`/`resolvedAt`).

### 4. Wealth Ledger & Brokers (5)

- `WealthAccount`: Core (`ownerId`, `name`, `type`, `status`, `currentBalance` `Decimal(18,2)`, `currency` default `"INR"`), bank/card (`accountNumber`, `bankName`, `creditLimit`, `billingCycle`, `dueDate`), investment (`isin`, `broker`, `dematAccount`, `holdingsLastSyncedAt`), loan/deposit (`loanType`, `interestRate`, `emiAmount`, `tenureMonths`, `startDate`, `endDate`, `maturityAmount`), asset/voucher (`provider`, `expiryDate`, AES-256-GCM encrypted `pin`), and notification offsets (`paymentNotifyDaysBefore` `[7,3,1,0]`, `expiryNotifyDaysBefore` `[7,0]`).
- `WealthTransaction`: Ledger (`accountId`, `type`, `amount` `Decimal(18,2)`, `currency`, `externalTradeId`, `brokerSource`, `date`, `balanceAfter` `Decimal(18,2)`, `units` `Decimal(18,4)`, `navPrice` `Decimal(18,4)`, optional `documentId`); `@@unique([accountId, externalTradeId])` for idempotent broker trade imports.
- `WealthAccountDocument`: Join table (`@@unique([accountId, documentId])`, `onDelete: Cascade`).
- `BrokerConnection`: Zerodha/Upstox connection (`provider`, `authMode`, `status`, AES-256-GCM encrypted `apiKeyEncrypted`/`apiSecretEncrypted`/`accessTokenEncrypted`, `syncStocks`, `syncMutualFunds`, `stockAccountId`, `mfAccountId`, `lastSyncedAt`, `lastTradeSyncedAt`, `historicalBackfilledAt`, `lastSyncSummary`).
- `BrokerHolding`: Equity/MF snapshot (`@@unique([accountId, connectionId, assetClass, symbol, exchange])`).

### 5. Credentials Vault, Email Sync, Family & Productivity (21)

- **Credentials Vault (5):** `PasswordVault` (KEK salt/iterations, lockout counters, recovery verifiers), `AppCredential` (`type`, client-encrypted envelope + `totpSecret`), `BankCredential`, `VaultShare` (`permission`), `PasswordAuditLog`.
- **Email Sync & Inbound (8):** `GmailConnection`, `OutlookConnection`, `EmailTransactionImport`, `EmailDocumentImport`, `EmailReminderImport`, `InboundEmailAttachment`, `EmailMessage`, `EmailAttachment`.
- **Family Sharing (3):** `FamilyInvitation` (`status`), `FamilyMembership` (`shareDocuments`, `shareWealth`, `shareCredentials`, `shareReminders`, `shareNotes`), `FamilyCredentialKey` (RSA-OAEP wrapped vault key).
- **Notes, Reminders, Notifications & Settings (5):** `NotePage` (`content`, `todosJson`, `imagesJson`, `color`, `isPinned`, `isArchived`), `Reminder` (`category`, `recurrence`, `dueDate`, optional `documentId` & `wealthAccountId`), `Notification`, `PushSubscription`, `PdfPasswordSettings`.

---

## Enums (27 Total)

- **Storage & Sync (5):** `StorageProvider` (`GOOGLE_DRIVE`), `StorageConnectionStatus` (`CONNECTED`, `SYNCING`, `SYNCED`, `PENDING`, `FAILED`, `DISCONNECTED`, `RECONNECT_REQUIRED`), `DocumentStorageStatus` (`ACTIVE`, `DELETED_EXTERNALLY`, `PENDING`, `FAILED`, `CONFLICT`), `SyncEventStatus` (`SUCCESS`, `FAILED`, `PENDING`), `SyncEventOperation` (`UPLOAD`, `DOWNLOAD`, `UPDATE`, `RENAME`, `MOVE`, `DELETE`, `CONFLICT`, `IMPORT`)
- **Sharing (4):** `FolderSharePermission` (`READ_ONLY`), `VaultSharePermission` (`READ_ONLY`, `FULL_ACCESS`), `FamilyInvitationStatus` (`PENDING`, `ACCEPTED`, `REJECTED`, `REVOKED`, `EXPIRED`), `EmergencyAccessStatus`
- **AI & Agent (6):** `AiStatus`, `AiJobStatus`, `AgentRunStatus`, `AgentActionStatus`, `AgentActionRisk` (`LOW`, `MEDIUM`, `HIGH`), `AgentRuleTrigger`
- **Wealth & Brokers (7):** `WealthAccountType` (20 values), `WealthAccountStatus` (`ACTIVE`, `INACTIVE`, `CLOSED`, `FROZEN`), `TransactionType`, `BrokerProvider` (`ZERODHA`, `UPSTOX`), `BrokerAuthMode`, `BrokerConnectionStatus`, `BrokerAssetClass`
- **Credentials, Email & Reminders (5):** `CredentialType`, `GmailConnectionStatus`, `EmailTransactionImportStatus`, `ReminderCategory`, `ReminderRecurrence`
