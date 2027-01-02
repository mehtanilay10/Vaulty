# Vaulty — Deployment & Operations

## Vercel Deployment

- **Build Command (`package.json`):** `yarn vercel-build`:
  ```bash
  prisma generate && prisma migrate deploy && cross-env NODE_OPTIONS=--max-old-space-size=4096 next build
  ```
- **Typecheck Note (`next.config.ts`):** `typescript.ignoreBuildErrors` is `true` inside `next build` for build speed; type integrity is enforced pre-push (`.husky/pre-push`) and in CI (`.github/workflows/ci.yml`) via `yarn type-check`.
- **Vercel Cron (`vercel.json`):**
  - `GET /api/cron/reminders` at `30 3 * * *` (03:30 UTC daily).
  - `GET /api/cron/emergency-access` at `0 4 * * *` (04:00 UTC daily).

---

## GitHub Actions Workflows (`.github/workflows/`)

| Workflow                  | Trigger              | Purpose                                                                                                                           |
| :------------------------ | :------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                  | Push / PR to `main`  | `yarn install --immutable`, `yarn npm audit --severity high`, `yarn prisma generate`, `yarn lint`, `yarn type-check`, `yarn test` |
| `codeql.yml`              | Push / PR / Schedule | CodeQL static security analysis                                                                                                   |
| `playwright.yml`          | Push / PR / Manual   | Playwright Chromium E2E suite                                                                                                     |
| `agent-briefing-cron.yml` | Scheduled            | Triggers `/api/cron/agent-briefing` (`CRON_SECRET` Bearer)                                                                        |
| `ai-worker-cron.yml`      | Scheduled            | Triggers `/api/cron/ai-worker` (`CRON_SECRET` Bearer)                                                                             |
| `broker-sync-cron.yml`    | Scheduled            | Triggers `/api/cron/broker-sync` (`CRON_SECRET` Bearer)                                                                           |
| `email-sync-cron.yml`     | Scheduled            | Triggers `/api/cron/email-sync` (`CRON_SECRET` Bearer)                                                                            |

---

## Git Hooks (`.husky/`)

- **`pre-commit`:** Runs `yarn lint-staged` (`*.{ts,tsx,js,jsx,json,css,md}` -> `prettier --write` + `eslint --fix`).
- **`pre-push`:** Runs `yarn type-check && yarn lint`.

---

## Operational Notes

- **Startup Fail-Fast:** `src/instrumentation.ts` runs `validateEnvironment()` on Node.js server boot; missing `DATABASE_URL`, `AUTH_SECRET`, or `CSRF_SECRET` throws in production.
- **Standalone Workers:** For workloads exceeding serverless timeouts, run `yarn ai:worker` (`src/workers/ai-worker.ts`) and `yarn worker:email` (`src/workers/email-worker.ts`) on a persistent worker host.
