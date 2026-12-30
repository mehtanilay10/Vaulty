# Vaulty — Next.js 16 & React 19 Guidelines

> **Framework Docs:** Vaulty runs **Next.js `16.5.3`** and **React `19.3.1`**. Consult `node_modules/next/dist/docs/` before using unfamiliar or changing Next.js APIs.

---

## 1. Request Gate (`src/proxy.ts`)

- Next.js 16 uses `src/proxy.ts` (instead of `middleware.ts`) exporting `default auth(async (req) => ...)` and `config.matcher`.
- Validates `sessionVersion` on authenticated requests (`validateSessionVersion()`), returns `401` on unauthenticated `/api/*`, redirects unauthenticated pages to `/auth/signin?callbackUrl=...`, redirects authenticated `/` or `/auth/signin` to `/dashboard`, and issues the `csrf-token` cookie (`httpOnly: false`, `sameSite: "lax"`, `maxAge: 3600`).
- **Public Allowlist:** `/`, `/demo`, `/demo/*`, `/auth/signin`, `/auth/verify-request`, `/auth/reset-password`, `/auth/signout`, `/offline`, `/sw.js`, `/share/*`, `/api/share/*`, `/api/auth/*`, `/api/cron/*`, `/api/webhooks/*`, `/api/mcp`, `/api/integrations/google-drive/webhook*`, `/api/passwords/recovery/{verify,rekey}`, and `/api/dev-login` (when `NODE_ENV === "development"`).

## 2. Startup Hook (`src/instrumentation.ts`)

- `register()` skips `NEXT_RUNTIME === "edge"` and runs `validateEnvironment()` (`src/lib/env-validation.ts`) in the Node.js runtime.

## 3. App Router & Build Rules

- **Async Request APIs:** `cookies()`, `headers()`, `params`, and `searchParams` are async in Next.js 16—always `await` them.
- **Root Layout (`src/app/layout.tsx`):** Reads `getRequestLocale()`, sets `<html lang={locale} dir={locales[locale].dir} suppressHydrationWarning>`, loads `Plus_Jakarta_Sans`, `Newsreader`, and `JetBrains_Mono`, and wraps children in `ThemeProvider` -> `I18nProvider` -> `SessionProvider` -> `FeedbackProvider`.
- **Route Hygiene (`src/app/(app)/`):** Every authenticated route should have a sibling `loading.tsx` skeleton and breadcrumb entry in `src/components/shell/PageHeader.tsx`.
- **Externalized Server Packages (`next.config.ts`):** `pdfjs-dist`, `bcryptjs`, `googleapis`, `@google/genai`, `xlsx`, `web-push`.
- **Optimized Package Imports:** `lucide-react`, `react-markdown`, `remark-gfm`.
