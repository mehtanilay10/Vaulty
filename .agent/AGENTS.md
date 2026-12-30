# Vaulty — AI Agent Entry Point

> **Truth Contract:** All documentation under `.agent/` and `README.md` reflects checked-in code (`src/`, `prisma/`, `public/`, `scripts/`, `package.json`, `next.config.ts`, `vercel.json`, `.github/`). Inspect code before editing, keep one authoritative source per topic, and update the matching `.agent/` doc when behavior, routes, schemas, or env vars change.

---

## Documentation Routing Map

Read only the document(s) relevant to your task:

| Document                                                                     | Authoritative Scope                                                                 |
| :--------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- |
| [**`PRODUCT.md`**](./PRODUCT.md)                                             | App surfaces, modules, navigation routes, and business rules                        |
| [**`ARCHITECTURE.md`**](./ARCHITECTURE.md)                                   | Runtime topology, auth/proxy, storage, AI/email/broker workers, MCP, i18n           |
| [**`PROJECT_STRUCTURE.md`**](./PROJECT_STRUCTURE.md)                         | Annotated repository directory and file map                                         |
| [**`API.md`**](./API.md)                                                     | Catalog of all 130 API route handlers under `src/app/api/`                          |
| [**`DATA_MODEL.md`**](./DATA_MODEL.md)                                       | `prisma/schema.prisma` (47 models, 25 enums, 13 migrations)                         |
| [**`SECURITY_AND_CRYPTO.md`**](./SECURITY_AND_CRYPTO.md)                     | Envelope encryption, App Lock, recovery, authz, CSRF, rate limits, AI boundary      |
| [**`CODING_CONVENTIONS.md`**](./CODING_CONVENTIONS.md)                       | Server/client boundaries, Prisma `UNNEST`, Zod validation, `pdf-lib`, i18n usage    |
| [**`NEXTJS_GUIDELINES.md`**](./NEXTJS_GUIDELINES.md)                         | Next.js 16 App Router, `src/proxy.ts`, `src/instrumentation.ts`, React 19 rules     |
| [**`UI_DESIGN_SYSTEM.md`**](./UI_DESIGN_SYSTEM.md)                           | Theme tokens, `src/components/ui/` primitives, modals/blades, shell breadcrumbs     |
| [**`ERROR_HANDLING.md`**](./ERROR_HANDLING.md)                               | API error helpers, DB wake-up detection, error boundaries, log sanitization         |
| [**`TESTING.md`**](./TESTING.md)                                             | Vitest unit suite (59 files), Playwright E2E, mocking conventions                   |
| [**`DEVELOPMENT.md`**](./DEVELOPMENT.md)                                     | Prerequisites, Yarn 4 scripts, Prisma workflow, standalone workers, troubleshooting |
| [**`ENVIRONMENT_AND_CONFIGURATION.md`**](./ENVIRONMENT_AND_CONFIGURATION.md) | `.env` variables, `env-validation.ts`, `next.config.ts` CSP/headers, `constants.ts` |
| [**`DEPLOYMENT_AND_OPERATIONS.md`**](./DEPLOYMENT_AND_OPERATIONS.md)         | Vercel build, `vercel.json` cron, GitHub Actions workflows, Husky hooks             |

---

## Safe Change Workflow

1. **Inspect target slices first:** Read the App Router page, client component, API route, `src/lib/*` service, Prisma model, and sibling `*.test.ts` before editing.
2. **Follow the authoritative doc:** Apply security/authz rules from [`SECURITY_AND_CRYPTO.md`](./SECURITY_AND_CRYPTO.md), coding rules from [`CODING_CONVENTIONS.md`](./CODING_CONVENTIONS.md), and UI rules from [`UI_DESIGN_SYSTEM.md`](./UI_DESIGN_SYSTEM.md).
3. **Sync docs & config:** Update the relevant `.agent/*.md` file(s) and `.env.example` if routes, models, or env vars changed.
4. **Verify before finishing:**
   ```bash
   yarn type-check
   yarn lint
   yarn test
   yarn build
   ```
