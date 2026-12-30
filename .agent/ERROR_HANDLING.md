# Vaulty — Error Handling

## 1. API Route Responses (`src/lib/api-response.ts`)

- `apiSuccess<T>(data, options?)`: Returns `NextResponse.json(data, { status: options.status ?? 200, headers: { "Cache-Control": "private, no-store", ...options.headers } })`.
- `apiError(message, status, code?, headers?)`: Returns `NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status, headers: { "Cache-Control": "no-store", ...headers } })`.
- **Sanitization:** Never expose stack traces, raw database errors, OAuth tokens, master passwords, recovery answers, PINs, or full inbound email bodies in API responses or logs.

## 2. Database Connectivity Detection (`src/lib/db-error.ts`)

- `isDatabaseUnavailableError(error)` returns `true` for:
  - Prisma error codes in `TRANSIENT_DB_ERROR_CODES` (`src/lib/constants.ts`)
  - `error.name === "PrismaClientInitializationError"`
  - Error messages matching `/can't reach database server|timed out fetching|connection.*(closed|terminated|refused)/i`
- Error boundaries use this to render a friendly "Database is waking up" recovery state instead of a generic crash.

## 3. UI Error Boundaries & 404s

- **Root:** `src/app/error.tsx` and `src/app/not-found.tsx`
- **Authenticated App:** `src/app/(app)/error.tsx` and `src/app/(app)/not-found.tsx`
- **Reusable & Module Boundaries:** `src/components/ui/ErrorBoundary.tsx` and `src/components/planning-sharing/family/FamilyErrorBoundary.tsx`
- **i18n Resilience:** Error boundaries (`src/app/error.tsx`, `src/app/(app)/error.tsx`, `ErrorBoundary.tsx`) use `useTranslationSafe()` so fallback UIs never throw if `<I18nProvider>` is unavailable.

## 4. AI & Background Job Errors (`src/lib/gemini.ts`, `src/lib/ai/`)

- `isGeminiQuotaError(error)` detects HTTP `429` / `RESOURCE_EXHAUSTED` / quota messages and places the key into a 30-second cooldown (`markGeminiKeyCooldown()`).
- `isGeminiRetryableError(error)` detects `429`, `500`, `502`, `503`, `504`, `UNAVAILABLE`, and timeouts for fallback/retry handling.
- `AiJob` failures record `lastError` and use bounded retries/recovery rather than silent drops.
