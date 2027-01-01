<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Vaulty Agent Documentation

Start at [`.agent/AGENTS.md`](.agent/AGENTS.md), or jump directly to the authoritative guide for your task:

- **Product & Modules:** [`.agent/PRODUCT.md`](.agent/PRODUCT.md)
- **Architecture & Subsystems:** [`.agent/ARCHITECTURE.md`](.agent/ARCHITECTURE.md)
- **Repository Layout:** [`.agent/PROJECT_STRUCTURE.md`](.agent/PROJECT_STRUCTURE.md)
- **API Route Catalog:** [`.agent/API.md`](.agent/API.md)
- **Prisma Schema & Migrations:** [`.agent/DATA_MODEL.md`](.agent/DATA_MODEL.md)
- **Security, Authz & Crypto:** [`.agent/SECURITY_AND_CRYPTO.md`](.agent/SECURITY_AND_CRYPTO.md)
- **Coding Conventions & i18n:** [`.agent/CODING_CONVENTIONS.md`](.agent/CODING_CONVENTIONS.md)
- **Next.js 16 & React 19 Rules:** [`.agent/NEXTJS_GUIDELINES.md`](.agent/NEXTJS_GUIDELINES.md)
- **UI Design System & Shell:** [`.agent/UI_DESIGN_SYSTEM.md`](.agent/UI_DESIGN_SYSTEM.md)
- **Error Handling & Boundaries:** [`.agent/ERROR_HANDLING.md`](.agent/ERROR_HANDLING.md)
- **Testing (Vitest & Playwright):** [`.agent/TESTING.md`](.agent/TESTING.md)
- **Local Setup & Scripts:** [`.agent/DEVELOPMENT.md`](.agent/DEVELOPMENT.md)
- **Env Vars & Headers:** [`.agent/ENVIRONMENT_AND_CONFIGURATION.md`](.agent/ENVIRONMENT_AND_CONFIGURATION.md)
- **Deployment, Cron & CI:** [`.agent/DEPLOYMENT_AND_OPERATIONS.md`](.agent/DEPLOYMENT_AND_OPERATIONS.md)

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
