# Vaulty — Coding Conventions

## 1. Server / Client Boundaries

- Never import `node:crypto` or Node-only modules into `"use client"` files (e.g., server recovery verification lives in `src/lib/key-recovery-verify.ts`, separate from client-safe `src/lib/key-recovery.ts`).
- `src/lib/constants.ts` uses `import type` only so it stays runtime-dependency-free and safe for client components.
- Never import `@/i18n/server` (`next/headers`) from client components.

## 2. Database & Prisma Safety

- **Avoid `P2028` Transaction Timeouts:** Never run sequential `await tx.*.update()` loops inside `prisma.$transaction(...)`. Batch with `updateMany` or `UPDATE ... FROM UNNEST(...)` in chunks (see `recalculateAccountRunningBalances` in `src/lib/wealth-balance.ts` — 500-row chunks — and `src/app/api/wealth/accounts/[id]/merge/route.ts`).
- **Push Filters to SQL:** Filter in Prisma `where` clauses rather than fetching large result sets and filtering in JS.

## 3. Input Validation & Resource Bounds

- Parse JSON bodies with `readJsonRecord(req)` (`src/lib/api-validation.ts`) or `.strict()` Zod schemas.
- Enforce `MAX_UPLOAD_SIZE` (default 50 MB), `MAX_UPLOAD_FOLDER_DEPTH` (20 levels), `MAX_NOTE_IMAGE_DATA_URL_CHARS` (`7_500_000`), and takeout ZIP ceilings (50 files max, 50 MB/file, 200 MB cumulative).
- Slice pooled Node `Buffer`s cleanly before passing to `pdf-lib` (`toExactUint8Array` in `src/lib/scanner/pdf-stitcher.ts`).

## 4. Wealth Domain Rules (`src/lib/wealth.ts`)

- Keep `isPhysicalAssetType()` (`REAL_ESTATE`, `GOLD`, `SILVER`, `JEWELLERY`, `VEHICLE`, `COLLECTIBLE`) out of exact financial net worth totals (`calculateWealthSummary()`).
- Normalize `VOUCHER` -> `GIFT_CARD` via `normalizeWealthAccountType()` when displaying/grouping.
- Aggregate multi-currency balances strictly per ISO currency code.

## 5. Internationalization (`src/i18n/`)

- Reference keys via `K.*` from `@/i18n` (`t(K.settings.language.title)` or `<T k={K.system.notFound.title} />`); `K` is derived at runtime from `en` in `src/i18n/keyObject.ts` (zero codegen).
- Use `useTranslation()` in standard client components, `useTranslationSafe()` in error boundaries, and `getTranslations()` from `@/i18n/server` in Server Components / `generateMetadata`.
- Use `formatDate`, `formatDateTime`, and `formatNumber` from `useTranslation()` (or `src/i18n/format.ts`) instead of raw `.toLocaleDateString()` / `.toLocaleString()`.

## 6. Formatting & Linting

- ESLint (`eslint-config-next` + `eslint-plugin-simple-import-sort`) and Prettier are enforced via Husky `pre-commit` (`yarn lint-staged`) and `pre-push` (`yarn type-check && yarn lint`).
- Keep existing comments/docstrings intact unless changing the documented behavior.
