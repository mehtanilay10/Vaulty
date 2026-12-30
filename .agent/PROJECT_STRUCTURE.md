# Vaulty — Project Structure

```text
prisma/
  schema.prisma                 # PostgreSQL schema (47 models, 25 enums)
  migrations/                   # 13 ordered SQL migrations
  seed.ts                       # Database seed script (`yarn db:seed`)

public/
  manifest.json                 # PWA manifest
  sw.js                         # Service worker (offline fallback, static cache, Web Push)
  favicon.svg, vaulty-*.svg     # App icons & branding

scripts/
  codemod-i18n-keys.mjs         # One-off codemod rewriting string keys to K.*
  download-emails.ts            # `yarn emails:download`
  identify-bank-senders.ts      # `yarn emails:identify-senders`
  process-emails-local.ts       # `yarn emails:process`
  reset-emails-and-wealth.ts    # `yarn emails:reset`
  reset-stale-ai.mjs            # Stale AI job cleanup helper

src/
  auth.ts                       # Auth.js v5 config (Google + Resend, resilientAdapter, JWT)
  instrumentation.ts            # Next.js startup hook calling validateEnvironment()
  proxy.ts                      # Next.js 16 request gate (auth, sessionVersion, CSRF cookie)
  hooks/
    useGoogleDriveStatus.ts     # Client hook for Drive connection & sync state
  types/
    index.ts, credentials.ts, family.ts, notes.ts, next-auth.d.ts
  workers/
    ai-worker.ts                # Standalone Gemini AiJob daemon (`yarn ai:worker`)
    email-worker.ts             # Standalone Gmail/Outlook polling daemon (`yarn worker:email`)
  i18n/
    I18nProvider.tsx            # Client context (useSyncExternalStore, locale/dir sync)
    dictionaries/
      en.ts                     # Source English dictionary + Widen<T> Dictionary type
      index.ts                  # Locale -> dictionary registry
    format.ts                   # formatDateValue, formatDateTimeValue, formatNumberValue
    index.ts                    # Client barrel exports
    keyObject.ts                # Runtime-derived `K` key tree from `en`
    keys.ts                     # `TranslationKey` union & `TFunc` type
    locales.ts                  # `locales` metadata (`label`, `nativeLabel`, `dir`, `intlLocale`)
    server.ts                   # Server-only `getRequestLocale` & `getTranslations`
    translate.ts                # Shared `lookup` & `interpolate`
  app/
    globals.css                 # Tailwind v4 @theme tokens (Warm Alabaster / Obsidian Atelier)
    layout.tsx                  # Root async layout (fonts, locale/dir, providers)
    page.tsx                    # Public landing page
    error.tsx, not-found.tsx    # Root error boundary & 404
    demo/                       # Public browser-only interactive sandbox
    onboarding/                 # First-run setup wizard
    offline/page.tsx            # PWA offline fallback
    share/[token]/page.tsx      # Public shared document viewer
    auth/                       # signin, signout, verify-request, reset-password
    contexts/UploadContext.tsx  # Shared UploadModal & CameraScanModal state
    (app)/                      # Authenticated workspace routes + loading.tsx + error.tsx
    api/                        # 130 REST, MCP, cron, webhook, OAuth, and admin route handlers
  components/
    ai-assistant/               # AgentClient, AgentActionCards, McpAccessClient, ChatClient
    app-lock/                   # AppLockProvider & AppLockScreen (PIN + Passkey)
    auth/                       # AuthShell, SignInButton, SignInButtons
    dashboard/                  # DashboardOverviewClient, LifeAdminChecklist
    demo/                       # DemoContext, DemoWorkspace
    i18n/                       # `<T k={...} vars={...} />` Client Component
    icons/                      # VaultLogo
    landing/                    # ScrollStage 3D tour
    my-vault/
      credentials/              # PasswordsClient, PasswordCard, AuthenticatorCard, QRScannerModal
      documents/                # DocumentsClient, DocumentDetailClient, DocumentQA, CameraScanModal, UploadModal, ShareModal
      folders/                  # FoldersClient, FolderDetailClient, CreateFolderModal, FolderPropertiesModal
      notes/                    # NotesClient, NoteEditor (TipTap + raw MD + GFM preview)
      wealth/                   # AccountList, AssetList, TransactionList, BrokerIntegrationPanel, MergeAccountModal
    notifications/              # NotificationsClient, PushNotificationSetup
    onboarding/                 # OnboardingWizard
    planning-sharing/           # family/, reminders/, share/, shared/
    providers/                  # ThemeProvider, SessionProvider, FeedbackProvider
    search/                     # SearchClient
    settings/                   # SettingsClient, MasterPasswordManager, PdfPasswordSettings
    shell/                      # AppShell, Navbar, Sidebar, MobileNav, PageHeader, CommandPalette, AppFooter, SiteFooter
    ui/                         # 30 reusable UI primitives (Button, Modal, Blade, Card, etc.)
  lib/
    agent/                      # runner.ts, tools.ts, missions.ts, embeddings.ts, types.ts
    ai/                         # job-service.ts, worker.ts, processor.ts, retry.ts
    broker/                     # config.ts, crypto.ts, zerodha.ts, upstox.ts, sync-engine.ts, csv-import.ts
    gmail/, outlook/            # Gmail & Outlook OAuth + transaction classification
    google-drive/               # Google Drive OAuth & token crypto
    mcp/                        # server.ts, tokens.ts, scopes.ts
    scanner/                    # perspective.ts, pdf-stitcher.ts
    storage/                    # provider.ts, factory.ts, google-drive-provider.ts
    sync/                       # email-sync-engine.ts, inbound-email-service.ts, resend-webhook-verifier.ts, drive-sync.ts
    *.ts                        # authz.ts, constants.ts, csrf.ts, db-error.ts, envelope-crypto.ts, server-crypto.ts, wealth.ts, etc.

e2e/                            # Playwright specs
```
