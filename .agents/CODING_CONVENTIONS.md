# Vaulty — Coding Conventions & Engineering Guardrails

These conventions reflect the actual patterns established in `src/`, `eslint.config.mjs`, and `tsconfig.json`.

---

## 1. TypeScript & Next.js Runtime Conventions

- **Strict Mode (`tsconfig.json`):** `strict: true`, `isolatedModules: true`, `@/*` alias pointing to `./src/*`. Note `next.config.ts` skips in-build `tsc` for Vercel speed (`ignoreBuildErrors: true`), so `yarn type-check` (`NODE_OPTIONS=--max-old-space-size=4096 tsc --noEmit`) is mandatory in CI and local checks.
- **Next.js 16 Dynamic Route Params:** Always treat `params` in route handlers and pages as asynchronous promises:
  ```ts
  export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  }
  ```
- **Server-External Heavy Packages (`next.config.ts`):** `pdfjs-dist`, `bcryptjs`, `googleapis`, `@google/genai`, `xlsx`, `web-push` are listed in `serverExternalPackages`. Do not import them into Client Components.
- **Node vs Browser Module Separation:** Modules imported by `"use client"` components MUST NOT import Node built-ins (`node:crypto`, `node:fs`, `node:net`). Keep browser-safe helpers separate from server verification logic:
  - Example: `src/lib/key-recovery.ts` (Web Crypto browser + server) vs. `src/lib/key-recovery-verify.ts` (Node `timingSafeEqual`).
  - Use `getWebCrypto()` (`src/lib/web-crypto.ts`) instead of assuming `globalThis.crypto` directly in mixed environments.

---

## 2. Database & Prisma Transaction Discipline

- **Single Client Singleton (`src/lib/prisma.ts`):** Always import `{ prisma }` from `@/lib/prisma`.
- **Transient DB Error Handling (`src/lib/db-error.ts`):** Use `isDatabaseUnavailableError(err)` to recognize Neon serverless cold-start / pooler timeouts (`P1001`, `P1002`, `P1008`, `P1017`, `P2024`, `PrismaClientInitializationError`) gracefully rather than misclassifying them as user errors.
- **Avoid Interactive Transaction Timeouts (`P2028`) & $N+1$ Queries:**
  - Never run `for (...) { await tx.model.update(...) }` over unbounded arrays inside `prisma.$transaction`. Interactive Prisma transactions have a short default timeout (~5s) and long sequential round-trips cause `P2028` ("Transaction not found...").
  - **Established pattern (`src/lib/wealth-balance.ts`):** Compute changes in memory inside the transaction and bulk-write in chunks of 500 via parameterized `UPDATE ... FROM UNNEST(${ids}::text[], ${values}::text[])`:
    ```ts
    await tx.$executeRaw`
      UPDATE "WealthTransaction" AS wt
      SET "balanceAfter" = v.balance_after::decimal(18, 2), "updatedAt" = NOW()
      FROM UNNEST(${ids}::text[], ${balances}::text[]) AS v(id, balance_after)
      WHERE wt.id = v.id AND wt."accountId" = ${accountId}
    `;
    ```
  - **Audit / Fan-out Writes:** Whenever possible, move independent lookups (`Promise.all`) before `prisma.$transaction` and fire non-critical audit logs/notifications (`createAuditLog`, `createNotification`) _after_ the transaction commits.
- **Push Authz Into Queries:** Filter ownership/shared relationships inside `where` clauses or recursive CTEs (`src/lib/authz.ts`), rather than loading unfiltered collections and filtering in JS.

---

## 3. API Handler Anatomy

Every cookie-authenticated REST handler under `src/app/api/` should follow this exact order:

1. **Authenticate:** `const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });`
2. **Rate Limit (on expensive/mutating/search routes):**
   ```ts
   const rateLimited = await userRateLimitResponse({ userId: user.id, ...RATE_LIMITS.scopeName });
   if (rateLimited) return rateLimited;
   ```
3. **CSRF Check (all `POST`/`PUT`/`PATCH`/`DELETE` routes authenticated by cookies):**
   ```ts
   if (!validateCSRFRequest(req)) {
     return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
   }
   ```
4. **Parse & Validate Input:** Use `readJsonRecord(req)` (`src/lib/api-validation.ts`, which also checks `application/json` content-type) and `.strict()` Zod schemas or explicit bounds checks. Validate URLs against SSRF rules before making outbound calls (never allow user-supplied broker base URLs; resolve via `src/lib/broker/config.ts`).
5. **Enforce Resource Authorization:** Verify `ownerId === user.id`, `checkFolderAccess`/`checkDocumentAccess`, `getVaultAccess`, or `checkFamilyModuleAccess` as appropriate.
6. **Sanitized Responses & Cache Control:** Use explicit `select` projections on sensitive models (`PasswordVault`, `BrokerConnection`, `StorageConnection`), return sanitized DTOs (e.g. `sanitizeBrokerConnection`, `withoutPin` / `withDecryptedPin`, `maskPdfPersonalValues`), use `apiSuccess` (`Cache-Control: private, no-store`) / `apiError` (`Cache-Control: no-store`) in `src/lib/api-response.ts`, and never return raw stack traces, storage IDs, or OAuth errors containing tokens to clients.

---

## 4. Client Mutation & React Standards

- **CSRF Client Helper (`src/lib/csrf-client.ts`):** Always attach `headers: csrfHeaders()` (or `csrfFetch` / spreading `csrfHeaders({ ... })`) on client `fetch` mutations so the `x-csrf-token` header is sent alongside the cookie.
- **React 19 Store & Hydration Hygiene:**
  - Use `useSyncExternalStore` rather than `setState` in `useEffect` for browser storage/hydration checks (see `Modal.tsx`, `Blade.tsx`, `AppShell.tsx`).
  - Do not conditionally omit hooks; guard logic cleanly.
- **Global Feedback (`FeedbackProvider`):** Use `useFeedback()` (`toast(...)` and `confirmAction(...)`) instead of native `window.alert()` or `window.confirm()`.
- **Accessible Interactive Controls:** Prefer native `<button>` and `<dialog>` (`Modal.tsx`). When toggling sections (like inactive account accordions in `AccountList.tsx`), include `aria-expanded` and explicit accessible labels.

---

## 5. Binary Data, Upload Bounds & `pdf-lib` Buffer Safety

- **Upload & Folder Hierarchy Bounds:** Enforce `MAX_UPLOAD_SIZE` (default 50 MB) and `UPLOAD_ALLOWED_MIME_TYPES` (`src/lib/file-validation.ts`). `POST /api/documents/upload` enforces `MAX_FOLDER_DEPTH = 20`, while `getFolderHierarchyPath()` (`src/lib/folder-path.ts`) guards traversal up to `MAX_FOLDER_DEPTH = 50` (`src/lib/constants.ts`) against circular folder references.
- Node's `Buffer.from(...)` frequently shares an underlying pooled `ArrayBuffer` (`byteOffset > 0`). Passing `buffer.buffer` directly to `pdf-lib` or Web APIs can read adjacent memory. Always slice to exact bounds (`toExactUint8Array` in `src/lib/scanner/pdf-stitcher.ts`):
  ```ts
  function toExactUint8Array(data: Uint8Array): Uint8Array {
    if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) return data;
    return new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  }
  ```

---

## 6. Wealth & Financial Calculation Integrity

- Always preserve currency isolation: **never sum amounts across different ISO currency codes**.
- Always check `isPhysicalAssetType(account.type)` when summarizing liquid/financial net worth vs. estimated fixed/physical property values (`calculateWealthSummary` in `src/lib/wealth.ts`).
- Normalize `VOUCHER` -> `GIFT_CARD` in rollups via `normalizeWealthAccountType`.
- Use `getBalanceDelta(accountType, txType, amount)` and `getStoredTransactionAmount` consistently so `CREDIT_CARD` and `LOAN` liability balances move inversely to asset balances (`PAYMENT` reduces liability debt; `PURCHASE` increases credit-card balance).

---

## 7. Secret & PII Redaction

Never print or serialize into logs, error responses, or audit metadata:

- Google/Microsoft/Zerodha/Upstox `accessToken`, `refreshToken`, `apiKey`, `apiSecret`
- Master passwords, recovery keys, unencrypted `AppCredential`/`BankCredential` fields, wealth account plaintext `pin`s
- Full inbound email HTML/text bodies or user personal PDF password values (`maskPdfPersonalValues` is required in settings responses)

---

## 8. AI Agent Tooling & Zero-Knowledge Discipline

- **Zero-Knowledge Exclusion:** Never expose `PasswordVault`, `AppCredential`, `BankCredential`, or decrypted wealth `pin` values in `AGENT_FUNCTION_DECLARATIONS` (`src/lib/agent/tools.ts`) or any Gemini prompt context.
- **Strict Tool Schemas & Human-in-the-Loop:** Validate every tool call's arguments with Zod schemas, enforce ownership / `checkDocumentAccess` / `checkFolderAccess` inside each executor, and stage state-changing mutations as `AgentAction` (`PENDING_APPROVAL`) unless `User.agentAutoApproveLowRisk` is enabled for `LOW`-risk tools only.
- **Agent Tool Taxonomy:** Keep `submit_plan`, `remember_fact`, and `recall_memories` as agent-internal control tools (never added to `TOOL_REQUIRED_SCOPE` in `src/lib/mcp/server.ts`); every new write tool must be registered in `WRITE_TOOL_META` (`src/lib/agent/tools.ts`) with a risk level and mirrored into `TOOL_REQUIRED_SCOPE` (e.g. `create_note`, `log_transaction` -> `actions:propose`). `AgentMemory` writes must stay deduplicated, capped (300/user), and secret-free per the system-prompt rule.
- **Non-Fatal Embedding Updates:** Post-OCR embedding indexing (`upsertDocumentEmbedding` in `src/lib/ai/worker.ts`) must catch and warn on errors without failing the primary `AiJob`.

---

## 9. Formatting & Git Hooks

- `husky` + `lint-staged` (`package.json`) runs `prettier --write` and `eslint --fix` on `*.{ts,tsx,js,jsx,json,css,md}`.
- Before pushing or merging, run `yarn type-check`, `yarn lint`, `yarn test`, and verify clean Next.js compilation.
