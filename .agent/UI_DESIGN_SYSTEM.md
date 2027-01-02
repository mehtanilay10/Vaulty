# Vaulty — UI Design System & Frontend Architecture

Dual-theme **"Obsidian Atelier" (Dark Default)** / **"Warm Alabaster & Ink" (Light)** archival aesthetic built with **Tailwind CSS `v4` (`@theme`)**, semantic CSS custom properties (`src/app/globals.css`), and native accessible browser primitives.

---

## 1. Typography & Font Loading (`src/app/layout.tsx`, `src/app/globals.css`)

| Role                | Font Family         | Variable                           | Purpose                                                                                   |
| :------------------ | :------------------ | :--------------------------------- | :---------------------------------------------------------------------------------------- |
| **Sans (Default)**  | `Plus Jakarta Sans` | `--font-sans`                      | UI labels, cards, tables, body copy (`14px`, `line-height: 1.5`)                          |
| **Editorial Serif** | `Newsreader`        | `--font-serif` (`.font-editorial`) | Hero headlines, landing editorial sections, display contrast                              |
| **Monospace**       | `JetBrains Mono`    | `--font-mono`                      | Balances (`tabular-nums`), TOTP countdown codes, kbd shortcuts (`Ctrl K`), vault metadata |

---

## 2. Color Tokens (`src/app/globals.css`)

`ThemeProvider` (`src/components/providers/ThemeProvider.tsx`) + an inline `<head>` script in `layout.tsx` apply `.dark` by default unless Light or System theme is selected.

### Brand Palette — Archival Cobalt

- **Light `--brand`:** `#1f48cb` (hover `#1839a8`, subtle `#eef3ff`, ring `rgba(31, 72, 203, 0.22)`)
- **Dark `--brand`:** `#5b87ff` (hover `#799eff`, subtle `rgba(91, 135, 255, 0.14)`, ring `rgba(91, 135, 255, 0.28)`)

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

### Status & Elevation Tokens

- **Status:** `--success` (`#047857` / `#10b981`), `--warning` (`#b45309` / `#f59e0b`), `--danger` (`#be123c` / `#fb7185`), `--info` (`#0369a1` / `#38bdf8`), each paired with `*-subtle`.
- **Elevation:** `shadow-fluent-2`, `shadow-fluent-4`, `shadow-fluent-8`, `shadow-fluent-16`, `shadow-fluent-64`.

### Module Accent Colors (`Sidebar.tsx`)

- Dashboard & Documents: `brand` (cobalt) | Wealth: `emerald-600` / `emerald-400` | Credentials: `purple-600` / `purple-400`
- Reminders: `amber-600` / `amber-400` | Notes: `teal-600` / `teal-400` | AI Agent: `brand` (cobalt)
- AI Chat: `cyan-600` / `cyan-400` | Email Sync: `indigo-600` / `indigo-400` | MCP Access: `sky-600` / `sky-400` | Family: `rose-600` / `rose-400`

---

## 3. Core UI Primitives (`src/components/ui/` & `src/components/ai-assistant/agent/`)

Always reuse the 33 primitives in `src/components/ui/` rather than hand-rolling overlays, badges, or controls:

- **Overlays & Panels:**
  - `Modal.tsx`: Native `<dialog>` + `showModal()`, `closedby="any"` (with pointer fallback), discrete top-layer exit animation (`closeWithAnimation`), mobile bottom-sheet (`rounded-t-xl`) or `fullScreenMobile`, Esc/backdrop dismissal.
  - `Blade.tsx`: Right-side slide-over drawer (`sm` to `full`) with focus trap (`Tab`/`Shift+Tab`), Esc handling, focus restoration, sticky header/subheader/footer, and wheel scroll locking.
- **Navigation, Command Bars & AI Iconography:**
  - `PageHeader.tsx` + `Breadcrumbs.tsx`: Resolves `STATIC_CRUMBS` and dynamic `/planning-sharing/family/[ownerId]/[module]` breadcrumbs for every `(app)` route.
  - `CommandBar.tsx`: (1) single primary solid CTA (`primary`), (2) secondary create/edit/workflow actions, (3) divider + `CommandBarFilterGroup` / `CommandBarButton variant="filter"` pill toggles for filters, (4) `farItems` on the right for view/currency toggles or isolated `danger` **Delete** actions.
  - `WealthSubNav.tsx` / `WealthHubClient.tsx`: `WealthTabsContext` switches Overview, Accounts (`?view=accounts`), and Assets (`?view=assets`) client-side via `window.history.pushState`, falling back to `<Link>` on nested pages.
  - **Iconography:** AI triggers/badges use `Sparkles`; Autonomous Agent uses `Bot` + `ShieldCheck` (`AgentClient.tsx`, `AgentActionCards.tsx`); `ScanText` is scoped to optical document crop/scan (`CameraScanModal.tsx`).
- **Agent Components (`src/components/ai-assistant/agent/`):**
  - `AgentClient.tsx` (collapsible Runs sidebar/drawer, mission thread, low-risk auto-run `Switch`, workflow launcher) and `AgentActionCards.tsx` (`AgentStepsTrace`, `AgentPlanCard`, `AgentRunMetricsBar`, `AgentActionList`).
- **Feedback, Inputs & Viewers:**
  - `Skeleton`, `EmptyState`, `Alert`, `Badge`, `AiStatusBadge`, `LoadingSpinner`, `ErrorBoundary`.
  - `Button` (max one primary solid CTA per visual section), `Input`, `Select`, `SearchableSelect`, `Textarea`, `Checkbox`, `Switch`, `Label`, `MultiSelectPills`, `FolderTreeSelect`, `Dropdown`, `Tabs`, `SectionHeader`.
  - `DocumentViewer`, `DocumentLinkPicker`, `DocumentPickerBlade`, `ResizableSplitPane`, `MermaidChart`, `StatCard`, `Card`, `UserAvatar`, `PWAInstallButton`.

---

## 4. App Shell Layout (`AppShell.tsx`) & Landing (`ScrollStage.tsx`)

- **Top Bar (`h-14` / `56px`, `Navbar.tsx`):** Sidebar collapse toggle, `VaultLogo`, centered search trigger (`Ctrl K` -> `CommandPalette.tsx`), theme toggle, Upload / Camera Scan split CTA, `NotificationsBell`, `KeyboardShortcutsModal` (`?`), and User profile menu (App Lock + Sign Out).
- **Collapsible Sidebar (`w-60` / `w-[72px]`, `Sidebar.tsx`):** Synced across tabs via `useSyncExternalStore` + `localStorage("vaulty-sidebar-collapsed")`.
- **Content Area:** Full width (`w-full`), `px-3 py-4 sm:px-4`, `animate-fade-up`, and `AppFooter`.
- **Mobile Nav (`MobileNav.tsx`):** Fixed 4-slot bottom bar (`Home`, `Documents`, `AI`, `More`) + full tools & quick-actions bottom sheet.
- **3D Landing Showcase (`ScrollStage.tsx`):** Sticky 5-chapter orbital tour (`520vh` track) for Documents, Wealth, Credentials, Reminders, and Notes with CSS `scroll()` progress bar, `view()` hero depth handoff, and Pause/Resume motion toggle (`prefers-reduced-motion` safe). `SiteFooter` renders on standalone external pages (`/share/*`).
