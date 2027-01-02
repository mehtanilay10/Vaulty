# Vaulty — Testing

## 1. Unit & Integration Tests (Vitest)

- **Config (`vitest.config.mts`):**
  - `environment: "node"`
  - `include: ["src/**/*.test.ts"]`
  - Path alias `@` -> `./src`
  - `clearMocks: true`, `restoreMocks: true`
- **Coverage:** **66** test files colocated with source modules across:
  - Crypto & security (`envelope-crypto.test.ts`, `key-recovery.test.ts`, `key-wrap.test.ts`, `csrf.test.ts`, `authz.test.ts`, `family-access.test.ts`, `app-lock/verify/route.test.ts`)
  - AI, agent & MCP (`gemini.test.ts`, `agent/tools-and-missions.test.ts`, `agent/embeddings.test.ts`, `mcp/server.test.ts`, `statement-parser.test.ts`)
  - Wealth & brokers (`wealth.test.ts`, `wealth-analytics.test.ts`, `wealth-balance.test.ts`, `broker/zerodha.test.ts`, `broker/upstox.test.ts`, `broker/sync-engine.test.ts`, `broker/csv-import.test.ts`, `broker/crypto.test.ts`, `broker/config.test.ts`)
  - Email sync & webhooks (`sync/email-sync-engine.test.ts`, `sync/inbound-email-service.test.ts`, `sync/resend-webhook-verifier.test.ts`, `webhooks/resend/inbound/route.test.ts`, `gmail/*.test.ts`, `outlook/oauth.test.ts`)
  - Documents, notes, scanner, family & API routes (`scanner/perspective.test.ts`, `scanner/pdf-stitcher.test.ts`, `family-service.test.ts`, `notes/*.test.ts`, `user/takeout/route.test.ts`, `search/omni/route.test.ts`, etc.)
- **Commands:**
  ```bash
  yarn test         # Single run (vitest run)
  yarn test:watch   # Interactive watch mode
  ```

## 2. End-to-End Tests (Playwright)

- **Config (`playwright.config.ts`):**
  - `testDir: "./e2e"`, `fullyParallel: true`, `timeout: 30_000`, `expect.timeout: 7_500`
  - Project: `Desktop Chrome` (`chromium`)
  - Artifacts on failure: `trace: "retain-on-failure"`, `screenshot: "only-on-failure"`, `video: "retain-on-failure"`
  - Web server: auto-starts `yarn dev --hostname 127.0.0.1` on `http://127.0.0.1:3000` when `PLAYWRIGHT_BASE_URL` is unset.
- **Commands:**
  ```bash
  yarn playwright:install   # Install Chromium + system deps
  yarn test:e2e             # Headless E2E run
  yarn test:e2e:ui          # Interactive Playwright UI
  ```

## 3. Quality Gate Commands

```bash
yarn type-check   # tsc --noEmit (4 GB heap)
yarn lint         # eslint .
yarn test         # vitest run
yarn build        # prisma generate && next build
```

CI (`.github/workflows/ci.yml`) enforces `yarn install --immutable`, `yarn npm audit --severity high`, `yarn prisma generate`, `yarn lint`, `yarn type-check`, and `yarn test` on every push/PR to `main`.
