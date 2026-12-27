# Vaulty — PostgreSQL & Prisma Data Model

> **Source of truth:** [`prisma/schema.prisma`](../prisma/schema.prisma) — **47 models** and **25 enums** running on PostgreSQL (`DATABASE_URL`).

---

## Migration History (`prisma/migrations/`)

| Migration                                      | Purpose                                                                                                                                                                                                           |
| :--------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261121000000_init`                          | Baseline Vaulty schema (Auth.js, Drive, Docs, AI, Chat, Wealth, Passwords, Email Sync, Family, Reminders, Push, SecurityRateLimit)                                                                                |
| `20261123110800_add_notes_and_totp`            | `NotePage`, `User` / `FamilyInvitation` / `FamilyMembership` note flags (`shareNotes`), `AppCredential.totpSecret`                                                                                                |
| `20261129110000_add_wealth_maturity_amount`    | `WealthAccount.maturityAmount` (`Decimal(18, 2)`) for FD/RD/PPF maturity tracking                                                                                                                                 |
| `20261129111500_default_expiry_reminder_7_0`   | Default `expiryNotifyDaysBefore` updated to `[7, 0]`                                                                                                                                                              |
| `20261130083000_consolidate_gift_card_voucher` | Normalize `VOUCHER` usage alongside `GIFT_CARD`                                                                                                                                                                   |
| `20261130085000_add_broker_integrations`       | `BrokerProvider`, `BrokerAuthMode`, `BrokerConnectionStatus`, `BrokerAssetClass`, `BrokerConnection`, `BrokerHolding`, `WealthAccount.holdingsLastSyncedAt`, `WealthTransaction.externalTradeId` & `brokerSource` |
| `20261201083000_add_physical_asset_types`      | Extended `WealthAccountType` enum with `REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`                                                                                                     |
| `20261201153000_add_cross_module_links`        | Added `WealthAccountDocument`, `WealthTransaction.documentId`, and `Reminder.documentId` / `Reminder.wealthAccountId` for cross-module linking                                                                    |
| `20261201180000_share_permission_enums`        | Promoted `FolderShare.permission` → `FolderSharePermission` (`READ_ONLY`) and `VaultShare.permission` → `VaultSharePermission` (`READ_ONLY`, `FULL_ACCESS`) from free-text `String`                               |
| `20261204000000_add_user_onboarding`           | `User.onboardingCompletedAt` (`DateTime?`) tracking first-run `/onboarding` wizard completion                                                                                                                     |
| `20261227083000_add_ai_agent_engine`           | `AgentRun`, `AgentAction`, `DocumentEmbedding`, `User.agentAutoApproveLowRisk`, `ChatMessage.agentRunId`, plus `AgentRunStatus`, `AgentActionStatus`, `AgentActionRisk` enums                                     |
| `20261227143500_add_mcp_tokens`                | `McpToken` table (`tokenPrefix`, SHA-256 `tokenHash`, `scopes`, `expiresAt`, `lastUsedAt`, `lastUsedIp`, `revokedAt`) for external MCP agent access                                                               |
| `20261227160000_agent_plan_memory_metrics`     | `AgentRun.planSummary`/`planJson`/`metricsJson` columns and new `AgentMemory` table (`kind`, `content`, `[userId, createdAt]` index) for durable agent planning, impact metrics & long-term memory                |

**Migration Rules:**

- Every schema edit MUST include an ordered SQL migration created with `yarn db:migrate` (dev) and deployed cleanly via `prisma migrate deploy` (`vercel-build`).
- Never push unmigrated production schema drift.

---

## Enum Reference (25 Enums)

### Storage & Sync (5)

- `StorageProvider`: `GOOGLE_DRIVE`
- `StorageConnectionStatus`: `CONNECTED`, `SYNCING`, `SYNCED`, `PENDING`, `FAILED`, `DISCONNECTED`, `RECONNECT_REQUIRED`
- `DocumentStorageStatus`: `ACTIVE`, `DELETED_EXTERNALLY`, `PENDING`, `FAILED`, `CONFLICT`
- `SyncEventStatus`: `SUCCESS`, `FAILED`, `PENDING`
- `SyncEventOperation`: `UPLOAD`, `DOWNLOAD`, `UPDATE`, `RENAME`, `MOVE`, `DELETE`, `IMPORT`, `CONFLICT`

### AI Processing & Autonomous Agent (5)

- `AiStatus`: `NOT_REQUESTED`, `QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`
- `AiJobStatus`: `QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`
- `AgentRunStatus`: `RUNNING`, `AWAITING_APPROVAL`, `COMPLETED`, `FAILED`
- `AgentActionStatus`: `PENDING_APPROVAL`, `EXECUTED`, `REJECTED`, `FAILED`
- `AgentActionRisk`: `LOW`, `MEDIUM`, `HIGH`

### Wealth & Broker Portfolio (7)

- `WealthAccountType` (20 values): `SAVINGS_ACCOUNT`, `CURRENT_ACCOUNT`, `CREDIT_CARD`, `MUTUAL_FUND`, `STOCK_PORTFOLIO`, `LOAN`, `PPF`, `PF`, `GIFT_CARD`, `VOUCHER`, `FIXED_DEPOSIT`, `RECURRING_DEPOSIT`, `CASH`, `REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`, `OTHER`
- `WealthAccountStatus`: `ACTIVE`, `INACTIVE`, `CLOSED`, `FROZEN`
- `TransactionType` (12 values): `DEPOSIT`, `WITHDRAWAL`, `PURCHASE`, `SALE`, `INTEREST`, `DIVIDEND`, `FEE`, `PAYMENT`, `REFUND`, `TRANSFER_IN`, `TRANSFER_OUT`, `ADJUSTMENT`
- `BrokerProvider`: `ZERODHA`, `UPSTOX`
- `BrokerAuthMode`: `OAUTH_DAILY`, `ANALYTICS_TOKEN`
- `BrokerConnectionStatus`: `CONNECTED`, `RECONNECT_REQUIRED`, `DISCONNECTED`
- `BrokerAssetClass`: `EQUITY`, `MUTUAL_FUND`

### Credentials, Email Sync, Family, Sharing & Reminders (8)

- `FolderSharePermission`: `READ_ONLY`
- `VaultSharePermission`: `READ_ONLY`, `FULL_ACCESS`
- `CredentialType`: `APP`, `BANK`
- `GmailConnectionStatus`: `CONNECTED`, `RECONNECT_REQUIRED`, `DISCONNECTED` _(reused by `OutlookConnection`)_
- `EmailTransactionImportStatus`: `PENDING`, `IMPORTED`, `DISMISSED` _(reused by `EmailDocumentImport` and `EmailReminderImport`)_
- `FamilyInvitationStatus`: `PENDING`, `ACCEPTED`, `REJECTED`, `REVOKED`, `EXPIRED`
- `ReminderCategory`: `DOCUMENT`, `PAYMENT`, `INSURANCE`, `SUBSCRIPTION`, `PERSONAL`
- `ReminderRecurrence`: `NONE`, `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`

---

## Model Catalog (47 Models)

### 1. Identity & Auth.js (`User`, `Account`, `Session`, `VerificationToken`)

- **`User`**: Central identity (`id` cuid, `email` unique, `emailVerified`, `image`, `defaultStorageProvider`, `sessionVersion` Int default `0` for global session revocation, notification toggles `reminderEmailsEnabled`, `reminderInAppEnabled`, `pushNotificationsEnabled`, agent preference `agentAutoApproveLowRisk` Boolean default `false`, first-run wizard flag `onboardingCompletedAt` DateTime?, and inbound email forwarding settings `inboundEmailToken` unique varchar(64), `inboundEmailSlug` unique varchar(64), `inboundEmailEnabled`, `inboundAllowedSenders` String[]). Cascades on delete across user-owned child relations.
- **`Account`**, **`Session`**, **`VerificationToken`**: Standard `@auth/prisma-adapter` models (`@@unique([provider, providerAccountId])`, `@@unique([identifier, token])`).

### 2. Documents, Folders & Sharing (`Folder`, `Document`, `ShareLink`, `Tag`, `DocumentTag`, `FolderShare`)

- **`Folder`**: Hierarchical tree (`parentId` self-relation `"FolderHierarchy"`), mapped to Google Drive (`storageProvider`, `storageFolderId`). Indexes: `[ownerId]`, `[parentId]`, `[storageFolderId]`.
- **`Document`**: Stored file record (`name`, `thumbnailUrl`, `mimeType`, `sizeBytes`, `folderId`, `ownerId`, Drive file pointers `storageFileId`, `storageParentId`, `storageModifiedAt`, `storageChecksum`, `storageVersion`, `storageWebViewLink`, `storageStatus`, AI sidecar Drive IDs `googleDriveSummaryFileId`, `googleDriveTextFileId`, `googleDriveInterpretationFileId`, `expiryDate`, `lastOpenedAt`). Indexes: `[ownerId]`, `[folderId]`, `[storageFileId]`, `[ownerId, lastOpenedAt]`, `[ownerId, expiryDate]`, `[expiryDate]`.
- **`ShareLink`**: Public tokenized share links (`token` unique, optional bcrypt `password`, `expiresAt`, `maxViews`, `viewCount`, `isActive`, `createdBy`). Indexes: `[token]`, `[documentId]`.
- **`Tag` & `DocumentTag`**: Normalized unique tags joined via composite PK `@@id([documentId, tagId])` with `[tagId]` index.
- **`FolderShare`**: Direct user-to-user read-only folder sharing (`@@unique([folderId, sharedWithUserId])`). Subfolders inherit access via recursive ancestor CTE queries in `src/lib/authz.ts`.

### 3. AI Processing, Grounded Chat & Autonomous Agent (`AiProcessing`, `AiJob`, `ChatSession`, `ChatMessage`, `AgentRun`, `AgentAction`, `AgentMemory`, `DocumentEmbedding`)

- **`AiProcessing`**: 1-to-1 per `Document` (`documentId` unique) holding `status` (`AiStatus`), `extractedText` (`@db.Text`), `summaryMarkdown`, `interpretationMarkdown`, `extractedMetadata` (`Json`), `errorMessage`, `modelUsed`, `processedAt`.
- **`AiJob`**: Durable PostgreSQL worker queue per document (`status` `AiJobStatus`, `attempts`, `maxAttempts` default 5, `availableAt`, `startedAt`, `completedAt`, `failedAt`, `lockedAt`, `lockedBy`, `lastHeartbeatAt`, `lastError`, `errorCode`). Index `[status, availableAt]` and `[documentId]`.
- **`ChatSession` & `ChatMessage`**: Multi-turn agent & document QA history (`role`, `content`, `referencedDocs`, `agentRunId`). Indexes: `[userId]`, `[sessionId]`, `[createdAt]`, `[sessionId, createdAt]`.
- **`AgentRun`**: Tracks autonomous tool-calling & proactive mission executions (`missionType`, `goal`, `status` `AgentRunStatus`, `stepsJson`, `finalResponse`, `durationMs`, plus `planSummary`/`planJson` for the explicit `submit_plan` reasoning steps and `metricsJson` for per-run impact metrics: tools used, read/write steps, actions proposed/executed, documents referenced, memories recalled, plan submitted). Index `[userId, createdAt]`, `[sessionId]`.
- **`AgentMemory`**: Durable per-user long-term agent memory (`kind`, `content` `@db.Text`) written by the `remember_fact` tool (deduplicated, capped at 300 rows/user with oldest-first eviction) and injected into the system prompt (latest 25) as untrusted context; `recall_memories` reads it back. Index `[userId, createdAt]`.
- **`AgentAction`**: Human-in-the-loop Confirm-to-Execute action proposals & executed records (`toolName`, `title`, `description`, `argsJson`, `risk` `AgentActionRisk`, `status` `AgentActionStatus`, `resultJson`, `executedAt`). Indexes: `[userId, status, createdAt]`, `[runId]`.
- **`DocumentEmbedding`**: Per-document hybrid vector embeddings (`model`, `dimensions`, `vectorJson`, `contentHash`) for cosine + keyword document retrieval without external DB extensions. Index `[userId]`.
- **`McpToken`**: Scoped Bearer tokens for external MCP clients (`name`, `tokenPrefix`, unique SHA-256 `tokenHash`, `scopes` String[], `expiresAt`, `lastUsedAt`, `lastUsedIp`, `revokedAt`). Indexes: `[userId, createdAt]`, `[userId, revokedAt]`.

### 4. Audit & Storage Sync (`AuditLog`, `StorageConnection`, `SyncEvent`)

- **`AuditLog`**: General security & document/wealth/email action log (`action`, `userId`, `documentId` nullable with `onDelete: SetNull`, `folderId`, `metadata` JSON string). Indexes: `[userId]`, `[userId, createdAt]`.
- **`StorageConnection`**: Per-user per-provider (`@@unique([userId, provider])`) Drive connection storing `rootFolderId`, `docsFolderId`, `summaryFolderId`, `textFolderId`, `interpretationFolderId`, AES-256-GCM encrypted `refreshToken`, `accessToken`, `expiresAt`, changes `pageToken`, and Drive webhook watch fields (`channelId`, `channelResourceId`, `channelExpiration`, `lastSyncedAt`).
- **`SyncEvent`**: Detailed upload/download/rename/move/delete/import/conflict log tied to `User`, optional `Document`, and optional `StorageConnection`.

### 5. Wealth Ledger & Broker Integrations (`WealthAccount`, `WealthTransaction`, `WealthAccountDocument`, `BrokerConnection`, `BrokerHolding`)

- **`WealthAccount`**:
  - Core fields: `ownerId`, `name`, `type` (`WealthAccountType`), `status` (`WealthAccountStatus`), `currentBalance` (`Decimal(18, 2)`), `currency` (default `"INR"`), `category`, `tags` String[], `notes`.
  - Bank/Credit Card fields: `accountNumber`, `bankName`, `branchName`, `creditLimit`, `billingCycle`, `dueDate` (day of month 1–31).
  - Investment fields: `isin`, `broker`, `dematAccount`, `holdingsLastSyncedAt`.
  - Loan / Term Deposit fields: `loanType`, `interestRate` (`Decimal(5, 2)`), `emiAmount` (`Decimal(18, 2)`), `tenureMonths`, `startDate`, `endDate`, `maturityAmount` (`Decimal(18, 2)`).
  - Gift Card / Voucher & Asset metadata: `provider`, `expiryDate`, `pin` (server AES-256-GCM `"enc:v1:..."` encrypted via `encryptWealthPin`).
  - Notification offsets: `paymentNotifyDaysBefore` (`[7, 3, 1, 0]`), `expiryNotifyDaysBefore` (`[7, 0]`).
  - Indexes: `[ownerId]`, `[ownerId, status]`, `[type]`, `[status]`.
- **`WealthTransaction`**: Ledger entry (`accountId`, `type`, `amount` `Decimal(18,2)`, `currency`, `description`, `referenceNumber`, `externalTradeId` varchar(120), `brokerSource` varchar(24), `date`, `balanceAfter` `Decimal(18,2)`, `category`, `subcategory`, `units` `Decimal(18,4)`, `navPrice` `Decimal(18,4)`, `notes`, `attachments`, optional `documentId` linking to `Document` with `onDelete: SetNull`).
  - Constraints & Indexes: `@@unique([accountId, externalTradeId])` for idempotent broker trade imports, `[accountId]`, `[accountId, date]`, `[date]`, `[type]`, `[documentId]`.
- **`WealthAccountDocument`**: Join table linking `WealthAccount` and `Document` (`@@unique([accountId, documentId])`, `onDelete: Cascade` on both sides). Indexes: `[accountId]`, `[documentId]`.
- **`BrokerConnection`**: Zerodha / Upstox connection per user (`label`, `provider`, `authMode`, `status`, `brokerUserId`, `brokerUserName`, AES-256-GCM encrypted `apiKeyEncrypted`, `apiSecretEncrypted`, `accessTokenEncrypted`, `tokenExpiresAt`, toggles `syncStocks`, `syncMutualFunds`, linked `stockAccountId` (`"BrokerStockAccount"`), `mfAccountId` (`"BrokerMfAccount"`), `lastSyncedAt`, `lastTradeSyncedAt`, `historicalBackfilledAt`, `lastSyncError`, `lastSyncSummary` Json).
- **`BrokerHolding`**: Equity & Mutual Fund snapshot rows (`accountId`, `connectionId`, `assetClass`, `symbol`, `isin`, `exchange`, `instrumentName`, `folio`, `quantity`, `t1Quantity`, `averagePrice`, `lastPrice`, `investedValue`, `currentValue`, `pnl`, `dayChange`, `dayChangePct`, `lastSyncedAt`).
  - Unique constraint: `@@unique([accountId, connectionId, assetClass, symbol, exchange])`.

### 6. Email Connections & Auto-Import Staging (`GmailConnection`, `OutlookConnection`, `EmailTransactionImport`, `EmailDocumentImport`, `EmailReminderImport`, `InboundEmailAttachment`)

- **`GmailConnection` & `OutlookConnection`**: 1-to-1 per user (`ownerId` unique), holding `emailAddress`, encrypted `refreshTokenEncrypted`, `status`, `lastSyncedAt`, `syncPageToken` (plus `syncLookbackDays` on Gmail).
- **`EmailTransactionImport`**: Candidate/imported/dismissed transactions (`@@unique([ownerId, emailMessageId])`) with AI confidence/reason, `sourceProvider` (`GMAIL` / `OUTLOOK` / `INBOUND`), matched `accountId`, and `referenceNumber`.
- **`EmailDocumentImport`**: Discovered policy/invoice/statement email candidates (`@@unique([ownerId, emailMessageId])`) with `documentTitle`, `documentType`, `filename`, `mimeType`, `attachmentId`, `extractedSummary`, `expiryDate`, `importedDocumentId`.
- **`EmailReminderImport`**: Discovered bill/renewal/payment due candidates (`@@unique([ownerId, emailMessageId])`) with `title`, `category`, `dueAt`, `amount`, `currency`, `importedReminderId`.
- **`InboundEmailAttachment`**: Temporarily staged binary PDF/image buffers (`data Bytes`, `sizeBytes`) from Resend inbound webhooks awaiting import (`[userId, emailMessageId]`, `[createdAt]`).

### 7. Zero-Knowledge Password Vault (`PasswordVault`, `AppCredential`, `BankCredential`, `VaultShare`, `PasswordAuditLog`)

- **`PasswordVault`**: 1-to-1 per user (`userId` unique), storing bcrypt `masterPasswordHash`, `encryptionSalt`, `isConfigured`, `kdfIterations` (client updates to `600000`), lockout state (`failedAttempts`, `lockedUntil`), reset tokens (`resetToken` SHA-256 hash unique, `resetTokenExpires`), offline recovery envelope (`recoveryKeyId` unique, `recoveryKeyHash`, `recoveryEncryptedKEK`, `recoverySalt`, `recoveryIv`, `recoveryKdfIterations`, `recoveryQuestions` JSON), RSA-OAEP family sharing keypair (`familyPublicKey`, `familyEncryptedPrivateKey`, `familyPrivateKeyIv`, `familyKeyUpdatedAt`), and cross-device App Lock hashes (`appLockPinHash`, `appLockWrappedKey`).
- **`AppCredential`**: Ciphertext envelopes (`name`, `url`, `username`, `password`, optional `totpSecret`), `isFavorite`, `lastAccessedAt`, `icon`, `iconColor`.
- **`BankCredential`**: Ciphertext envelopes (`name`, `username`, `netbankPassword`, `atmPin`, `upiPin`, `mobileAppPin`, `mobileTransactionPin`), `isFavorite`, `lastAccessedAt`.
- **`VaultShare`**: Direct vault share (`@@unique([vaultId, sharedWithId])`, `permission` `"READ_ONLY"` or `"FULL_ACCESS"`).
- **`PasswordAuditLog`**: Vault-scoped security audit trail (`action`, `credentialType`, `credentialId`, `metadata`, `ipAddress`, `userAgent`).

### 8. Family Sharing (`FamilyInvitation`, `FamilyMembership`, `FamilyCredentialKey`)

- **`FamilyInvitation`**: Email invitations (`@@unique([ownerId, email])`, `token` unique, `status`, per-module boolean flags `shareDocuments`, `shareWealth`, `shareCredentials`, `shareReminders`, `shareNotes`, `expiresAt`, `respondedAt`).
- **`FamilyMembership`**: Active household link (`@@unique([ownerId, memberId])`) holding the authoritative server-checked boolean module flags.
- **`FamilyCredentialKey`**: 1-to-1 per `FamilyMembership` (`membershipId` unique) holding the owner's vault KEK encrypted with the member's `familyPublicKey` (`wrappedKey`, `keyVersion`).

### 9. Reminders, Notifications, Push, Notes, PDF Settings & Rate Limiting (`Reminder`, `Notification`, `PushSubscription`, `NotePage`, `PdfPasswordSettings`, `SecurityRateLimit`)

- **`Reminder`**: Scheduled personal/payment/document/insurance/subscription items (`dueAt`, `recurrence`, `notifyDaysBefore` `[7, 1, 0]`, `notifyInApp`, `notifyByEmail`, `isCompleted`, `isActive`, optional `documentId` & `wealthAccountId` with `onDelete: SetNull`). Compound index `[isActive, isCompleted, dueAt]` powers the daily reminder worker; indexed on `[documentId]` and `[wealthAccountId]`.
- **`Notification`**: Unified inbox feed (`type`, `title`, `message`, `metadata`, `actionUrl`, `idempotencyKey` unique to prevent duplicate cron alerts, `read`, `emailSentAt`, `emailLastError`, `pushSentAt`, `pushLastError`).
- **`PushSubscription`**: VAPID browser subscriptions (`endpoint` unique, encrypted `p256dh` & `auth`, `userAgent`).
- **`PdfPasswordSettings`**: 1-to-1 per user (`userId` unique) holding server AES-256-GCM `encryptedConfig` (personal tokens `firstName`, `lastName`, `mobile`, `dateOfBirth`, `pan`, custom variables, and institution pattern templates).
- **`NotePage`**: Markdown note documents (`title`, `content` `@db.Text`, structured `todos` Json, `images` Json, `color`, `isPinned`, `isArchived`).
- **`SecurityRateLimit`**: Atomic PostgreSQL rate limiter (`key` PK, `attempts`, `windowStartedAt`, `blockedUntil`, `updatedAt`).
