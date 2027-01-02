# Vaulty — Local Development

## Prerequisites

- **Node.js:** 22+
- **Package Manager:** Yarn `4.5.3` (`corepack enable`)
- **Database:** PostgreSQL (local or Neon)

## Initial Setup

```bash
corepack enable
yarn install --immutable
cp .env.example .env   # configure required variables (see ENVIRONMENT_AND_CONFIGURATION.md)
yarn db:generate
yarn db:migrate
yarn dev
```

## Available Scripts (`package.json`)

| Script                             | Command / Purpose                                                                               |
| :--------------------------------- | :---------------------------------------------------------------------------------------------- |
| `yarn dev` / `yarn start`          | `next dev` / `next start`                                                                       |
| `yarn build` / `yarn build:fast`   | `prisma generate && next build` (with 4 GB `NODE_OPTIONS`; `build:fast` sets `FAST_BUILD=true`) |
| `yarn type-check`                  | `tsc --noEmit` (4 GB `NODE_OPTIONS`)                                                            |
| `yarn lint` / `yarn lint:fix`      | `eslint .` / `eslint . --fix`                                                                   |
| `yarn prettier:fix`                | `prettier --write .`                                                                            |
| `yarn db:generate`                 | `prisma generate`                                                                               |
| `yarn db:migrate` / `yarn db:push` | `prisma migrate dev` / `prisma db push`                                                         |
| `yarn db:studio` / `yarn db:seed`  | `prisma studio` / `tsx prisma/seed.ts`                                                          |
| `yarn ai:worker`                   | `tsx src/workers/ai-worker.ts` (continuous Gemini `AiJob` worker)                               |
| `yarn worker:email`                | `tsx src/workers/email-worker.ts` (continuous Gmail/Outlook polling worker)                     |
| `yarn emails:download`             | `tsx scripts/download-emails.ts` (local-only; `scripts/` is gitignored)                         |
| `yarn emails:identify-senders`     | `tsx scripts/identify-bank-senders.ts` (local-only; `scripts/` is gitignored)                   |
| `yarn emails:process`              | `tsx scripts/process-emails-local.ts` (local-only; `scripts/` is gitignored)                    |
| `yarn emails:reset`                | `tsx scripts/reset-emails-and-wealth.ts` (local-only; `scripts/` is gitignored)                 |

## Troubleshooting

- **Windows `EPERM` on `prisma generate`:** If a running `next dev` / `next start` process locks `node_modules/.prisma/client/query_engine-windows.dll.node`, stop the dev server or run `yarn cross-env NODE_OPTIONS=--max-old-space-size=4096 next build` when `prisma/schema.prisma` has not changed.
- **`xlsx` Dependency:** Installed directly from SheetJS CDN (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`) in `package.json`; do not replace it with the stale npm package.
- **Database Cold Start:** Transient Neon/pooler errors are handled by `isDatabaseUnavailableError()` (`src/lib/db-error.ts`) in UI error boundaries.
