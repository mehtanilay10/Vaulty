# Vaulty — UI Design System & Frontend Architecture

Vaulty implements a dual-theme **"Obsidian Atelier" (Dark Default) / "Warm Alabaster" (Light)** archival aesthetic built with **Tailwind CSS `v4` (`@theme`)**, semantic CSS custom properties ([`src/app/globals.css`](../src/app/globals.css)), crisp typography, and native accessible browser primitives.

---

## 1. Typography & Font Loading (`src/app/layout.tsx`, `src/app/globals.css`)

| Role                | Font Family         | Variable                           | Purpose                                                                                       |
| :------------------ | :------------------ | :--------------------------------- | :-------------------------------------------------------------------------------------------- |
| **Sans (Default)**  | `Plus Jakarta Sans` | `--font-sans`                      | UI labels, cards, tables, body copy (`14px`, `line-height: 1.5`)                              |
| **Editorial Serif** | `Newsreader`        | `--font-serif` (`.font-editorial`) | Hero headlines, landing editorial sections, display contrast                                  |
| **Monospace**       | `JetBrains Mono`    | `--font-mono`                      | Balances (`tabular-nums`), TOTP countdown codes, kbd shortcuts (`Ctrl K`), API/vault metadata |

---

## 2. Color Tokens (`src/app/globals.css`)

`ThemeProvider` (`src/components/providers/ThemeProvider.tsx`) + an inline `<head>` script in `layout.tsx` apply `.dark` by default unless the user explicitly selects Light or System theme.

### Brand Palette — Archival Cobalt

- Light Primary `--brand`: `#1f48cb` (hover `#1839a8`, subtle `#eef3ff`, ring `rgba(31, 72, 203, 0.22)`)
- Dark Primary `--brand`: `#5b87ff` (hover `#799eff`, subtle `rgba(91, 135, 255, 0.14)`, ring `rgba(91, 135, 255, 0.28)`)

### Surface, Border & Text Tokens

| Token                | Warm Alabaster (Light) | Obsidian Atelier (Dark)     |
| :------------------- | :--------------------- | :-------------------------- |
| `--background`       | `#f6f5f0`              | `#0b0e14`                   |
| `--surface`          | `#ffffff`              | `#12161f`                   |
| `--surface-elevated` | `#ffffff`              | `#171d29`                   |
| `--surface-muted`    | `#eeece5`              | `#1b2230`                   |
| `--border`           | `#d8d4c8`              | `rgba(242, 240, 235, 0.12)` |
| `--border-subtle`    | `#e7e4db`              | `rgba(242, 240, 235, 0.07)` |
| `--text-primary`     | `#12161f`              | `#f2f0eb`                   |
| `--text-secondary`   | `#434b59`              | `#c5c9d3`                   |
| `--text-muted`       | `#666e7d`              | `#8a92a3`                   |

### Status Tokens

- `--success` (`#047857` / `#10b981`), `--warning` (`#b45309` / `#f59e0b`), `--danger` (`#be123c` / `#fb7185`), `--info` (`#0369a1` / `#38bdf8`), each paired with a `*-subtle` badge background.

### Module Accent Colors (`Sidebar.tsx`)

- Dashboard & Documents: `brand` (cobalt)
- Wealth: `emerald-600` / `emerald-400`
- Credentials: `purple-600` / `purple-400`
- Reminders: `amber-600` / `amber-400`
- Notes: `teal-600` / `teal-400`
- AI Agent (`/ai-assistant/agent`): `brand` (cobalt)
- AI Chat (`/ai-assistant/chat`): `cyan-600` / `cyan-400`
- Email Sync (`/connections/email-sync`): `indigo-600` / `indigo-400`
- MCP Access (`/connections/mcp`): `sky-600` / `sky-400`
- Family (`/planning-sharing/family`): `rose-600` / `rose-400`

---

## 3. Core UI Primitives (`src/components/ui/` & `src/components/ai-assistant/agent/`)

Always reuse these primitives (30 primitives in `src/components/ui/`) instead of hand-rolling raw overlays, badges, or form controls:

- **Autonomous Agent Components (`src/components/ai-assistant/agent/`):**
  - `AgentClient.tsx`: Dedicated `/ai-assistant/agent` workspace mirroring the AI Chat shell — collapsible **Runs** history sidebar/mobile drawer, chat-style thread (user mission bubble + assistant bubble with `AgentPlanCard`, `AgentStepsTrace`, markdown response, `AgentRunMetricsBar`, `AgentActionList`, source links), pending-approvals bubble, Confirm-to-execute vs. Low-risk auto-run `Switch`, and a bottom workflow-launcher chip bar.
  - `AgentActionCards.tsx`: `AgentStepsTrace` (collapsible tool-execution timeline), `AgentPlanCard` (numbered explicit plan steps from `submit_plan`), `AgentRunMetricsBar` (per-run impact chips: tools, actions, docs, memories, duration), and `AgentActionList` (Confirm-to-Execute approval cards with risk badges and inline Approve & Run / Dismiss actions).

- **Overlays & Panels:**
  - `Modal.tsx`: Built on native HTML `<dialog>` + `showModal()`, `closedby="any"` (with pointer fallback), discrete top-layer exit animation (`closeWithAnimation`), bottom-sheet presentation on mobile (`rounded-t-xl`) or full-screen (`fullScreenMobile`), and Esc/backdrop dismissal.
  - `Blade.tsx`: Right-side slide-over inspection/workflow drawer (`sm` to `full` widths) with focus trap (`Tab`/`Shift+Tab`), Esc handling, focus restoration, sticky header/subheader/footer, and wheel scroll locking. Used by `BrokerIntegrationBlade`.
- **Navigation, Command Bars & AI Iconography:**
  - `PageHeader.tsx` + `Breadcrumbs.tsx`: Consistent top header across all `(app)` routes, resolving `STATIC_CRUMBS` and dynamic `/planning-sharing/family/[ownerId]/[module]` breadcrumbs automatically.
  - `CommandBar.tsx`: Standardized functional hierarchy across modules — (1) single primary solid CTA (`primary`), (2) secondary create/edit/workflow actions, (3) divider + AI actions or cross-page navigation links, and (4) `farItems` on the right for view/grouping/currency toggles or isolated `danger` **Delete** actions.
  - **AI & Agent Iconography:** AI-assisted triggers, badges, and settings use `Sparkles` from `lucide-react`, while the Autonomous Agent Command Center pairs `Bot` with `ShieldCheck` (`AgentClient.tsx`, `AgentActionCards.tsx`) and `ScanText` stays scoped to optical document boundary/crop scanning in `CameraScanModal`.
  - **Wealth Hub Navigation (`WealthSubNav.tsx`, `WealthHubClient.tsx`):** `WealthTabsContext` switches between Overview, Accounts (`?view=accounts`), and Assets (`?view=assets`) client-side on `/my-vault/wealth` via `window.history.pushState` while falling back to `<Link>` navigation on nested pages.
  - `SectionHeader.tsx`, `Tabs.tsx`, `Dropdown.tsx`.
- **Feedback, Loading & Empty States:**
  - `Skeleton.tsx`: Route-level `loading.tsx` skeletons matching each module's grid/table cadence.
  - `EmptyState.tsx`, `Alert.tsx`, `Badge.tsx`, `AiStatusBadge.tsx`, `LoadingSpinner.tsx`, `ErrorBoundary.tsx`.
- **Inputs & Controls:**
  - `Button.tsx` (enforces clear visual hierarchy — max one primary solid CTA per visual section), `Input.tsx`, `Select.tsx`, `Textarea.tsx`, `Checkbox.tsx`, `Switch.tsx`, `Label.tsx`, `MultiSelectPills.tsx`, `FolderTreeSelect.tsx`.
- **Rich Viewers & Chrome:**
  - `DocumentViewer.tsx`, `DocumentLinkPicker.tsx`, `MermaidChart.tsx`, `StatCard.tsx`, `Card.tsx`, `UserAvatar.tsx`, `PWAInstallButton.tsx`.

---

## 4. App Shell Layout (`AppShell.tsx`)

- **Fixed Top Bar (`h-14` / `56px`, `Navbar.tsx`):** Sidebar collapse toggle, `VaultLogo` home link, centered global search trigger (`Ctrl K`), theme toggle, Upload / Camera Scan split CTA, Notifications bell popover, Keyboard Shortcuts modal (`?`), and User profile dropdown (with App Lock trigger & Sign Out).
- **Fixed Collapsible Sidebar (`w-60` expanded / `w-[72px]` collapsed, `Sidebar.tsx`):** Synced across tabs via `useSyncExternalStore` + `localStorage("vaulty-sidebar-collapsed")`.
- **Content Area:** Max width `1440px`, responsive padding (`px-4 py-5 sm:px-6 lg:px-8`), `animate-fade-up`, and `AppFooter`.
- **Mobile Navigation (`MobileNav.tsx`):** Fixed 4-slot bottom navigation bar (`Home`, `Documents`, `AI`, `More`) + accessible full tools & quick-actions bottom sheet.

---

## 5. Scroll-Driven 3D Landing Showcase (`src/components/landing/ScrollStage.tsx`)

- **Scroll-Driven 3D-to-2D Scrollytelling Stage (`ScrollStage.tsx`):** Desktop sticky 5-chapter orbital tour (`520vh` track) matching Vaulty's 5 core modules (`Documents`, `Wealth`, `Credentials`, `Reminders`, `Notes`) with authentic module UI windows, Z-axis layer stagger, a native CSS `scroll()` progress bar, `view()` hero depth handoff and 3D card entry animations, and an explicit Pause/Resume motion control (`prefers-reduced-motion` safe).
- `SiteFooter.tsx` handles standalone external pages (`/share/*`), while `AppFooter` renders inside authenticated routes and `src/app/page.tsx` renders the marketing footer.
