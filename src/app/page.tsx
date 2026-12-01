"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Check,
  Cloud,
  FileText,
  Lock,
  LockKeyhole,
  Mail,
  ShieldCheck,
  ScanText,
  Users,
  Wallet,
  Bot,
  Search,
  Download,
  KeyRound,
  StickyNote,
  Camera,
} from "lucide-react";
import { VaultLogo } from "@/components/icons/VaultLogo";
import { SignInButton } from "@/components/auth/SignInButton";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { Vault3DShowcase } from "@/components/landing/Vault3DShowcase";
import { cn } from "@/lib/utils";

type PreviewTab = "overview" | "wealth" | "credentials" | "notes" | "ai";

const capabilities = [
  {
    number: "01",
    icon: FileText,
    title: "Documents, camera scan & Drive sync",
    description:
      "Organize PDFs and scans in nested folders with 4-corner perspective cropping, multi-page PDF stitching, append-page support, tags, and bidirectional Google Drive storage.",
    detail: "Nested folders · Perspective crop · Append pages · Share links",
    accent: "text-brand",
  },
  {
    number: "02",
    icon: Wallet,
    title: "Wealth, brokers & multi-currency ledgers",
    description:
      "Track bank accounts, cards, mutual funds, stocks, and loans per currency with Zerodha and Upstox portfolio sync, CSV/XLSX/PDF statement imports, and account merging.",
    detail: "Zerodha & Upstox sync · Multi-currency · Statement import",
    accent: "text-emerald-600 dark:text-emerald-400",
  },
  {
    number: "03",
    icon: Lock,
    title: "Credentials, 2FA & App Lock",
    description:
      "Store logins, banking PINs, and live 30s TOTP authenticator codes (with QR scan) secured by AES-256-GCM envelope encryption, App Lock PIN & Passkey, and offline recovery.",
    detail: "Envelope encryption · TOTP authenticator · PIN & Passkey lock",
    accent: "text-purple-600 dark:text-purple-400",
  },
  {
    number: "04",
    icon: StickyNote,
    title: "Notes & Markdown checklists",
    description:
      "Write in Rich Text, raw Markdown, or rendered GFM Preview with inline to-do checkboxes, clipboard screenshot paste, tables, pinning, and auto-save.",
    detail: "Rich text · Raw Markdown · Checklists · Image paste",
    accent: "text-teal-600 dark:text-teal-400",
  },
  {
    number: "05",
    icon: BellRing,
    title: "Reminders & calendar view",
    description:
      "Stay ahead of passport renewals, policy expiries, credit-card payment dues, and recurring schedules in List and Calendar views via inbox, email, or Web Push.",
    detail: "Monthly calendar · Card due alerts · Web Push",
    accent: "text-amber-600 dark:text-amber-400",
  },
  {
    number: "06",
    icon: ScanText,
    title: "Document understanding & grounded chat",
    description:
      "Generate structured Markdown summaries, plain-language interpretations, OCR text, and confidence-scored date extraction, plus conversational Q&A grounded in your files.",
    detail: "Summaries & interpretation · Date review · Source citations",
    accent: "text-cyan-600 dark:text-cyan-400",
  },
  {
    number: "07",
    icon: Mail,
    title: "Email sync & PDF unlocking",
    description:
      "Discover transactions, invoices, and due dates from Gmail, Outlook, or your private forwarding address (@inbound.example.com) with local encrypted PDF statement decryption.",
    detail: "Gmail & Outlook · Inbound forwarding · Local PDF rules",
    accent: "text-indigo-600 dark:text-indigo-400",
  },
  {
    number: "08",
    icon: Users,
    title: "Granular family sharing",
    description:
      "Invite household members by email with server-enforced read-only permissions scoped per module across Documents, Wealth, Credentials, Reminders, and Notes.",
    detail: "Per-module flags · Read-only enforcement · Instant revocation",
    accent: "text-rose-600 dark:text-rose-400",
  },
  {
    number: "09",
    icon: Search,
    title: "Universal omnibox & ZIP takeout",
    description:
      "Jump to any file, folder, ledger, login, or reminder with Ctrl + K, or download a complete client-streamed .zip archive of your files, ledgers, and metadata anytime.",
    detail: "Ctrl + K omnibox · Full vault search · Offline .zip takeout",
    accent: "text-text-primary",
  },
];

const principles = [
  "Google OAuth & magic links",
  "Zero-knowledge credentials & 2FA",
  "Direct Google Drive + camera scan",
  "Email auto-sync & ZIP takeout",
];

const PREVIEW_TABS: { id: PreviewTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "wealth", label: "Wealth" },
  { id: "credentials", label: "Credentials & 2FA" },
  { id: "notes", label: "Notes" },
  { id: "ai", label: "Email Sync & AI" },
];

export default function LandingPage() {
  const { data: session, status } = useSession();
  const [previewTab, setPreviewTab] = useState<PreviewTab>("overview");
  const isLoggedIn = !!session?.user;

  const cta = isLoggedIn ? (
    <Link href="/dashboard" className="btn btn-primary h-11 px-5 text-[13.5px]">
      Open your vault <ArrowUpRight className="h-4 w-4" />
    </Link>
  ) : (
    <SignInButton />
  );

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="command-bar sticky top-0 z-40">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="group flex shrink-0 items-center gap-2.5"
            aria-label="Vaulty home"
          >
            <VaultLogo size={28} className="shrink-0 text-brand" />
            <span className="text-base font-medium leading-none tracking-tight text-text-primary">
              Vaulty
            </span>
          </Link>

          <nav
            className="hidden items-center gap-7 text-sm font-medium text-text-secondary md:flex"
            aria-label="Main navigation"
          >
            <a href="#your-space" className="transition-colors hover:text-text-primary">
              Workspace
            </a>
            <a href="#ecosystem" className="transition-colors hover:text-text-primary">
              Ecosystem
            </a>
            <a href="#features" className="transition-colors hover:text-text-primary">
              Capabilities
            </a>
            <a href="#privacy" className="transition-colors hover:text-text-primary">
              Architecture
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            {isLoggedIn ? (
              <Link href="/dashboard" className="btn btn-secondary h-9 px-3.5 text-xs font-medium">
                Open vault <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
              </Link>
            ) : status !== "loading" ? (
              <Link
                href="/auth/signin"
                className="text-sm font-medium text-text-secondary transition-colors hover:text-text-primary px-2 py-1"
              >
                Sign in
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-border-subtle">
          <div
            className="atelier-grid-bg pointer-events-none absolute inset-0 opacity-40"
            aria-hidden="true"
          />
          <div className="relative mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="max-w-xl">
              <p className="mb-4 text-xs font-medium text-brand">
                Personal and family information space
              </p>

              <h1 className="text-[2.5rem] font-medium leading-[1.05] tracking-[-0.03em] text-text-primary sm:text-[3.35rem] lg:text-[3.75rem]">
                The important records in your life,{" "}
                <span className="font-editorial font-normal text-brand">kept together</span>
              </h1>

              <p className="mt-5 max-w-lg text-[15px] leading-[1.7] text-text-secondary">
                Documents, client-encrypted credentials, wealth ledgers, and deadline reminders,
                kept in one workspace backed by your Google Drive.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                {cta}
                <a
                  href="#features"
                  className="inline-flex h-11 items-center gap-1.5 px-2 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary"
                >
                  Explore capabilities <ArrowDownRight strokeWidth={1.5} className="h-4 w-4" />
                </a>
              </div>

              <div
                className="mt-8 grid grid-cols-1 gap-y-2 gap-x-5 border-t border-border-subtle pt-5 sm:grid-cols-2"
                aria-label="Product principles"
              >
                {principles.map((principle) => (
                  <span
                    key={principle}
                    className="inline-flex items-center gap-2 text-[12px] font-medium text-text-secondary"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0 text-success" />
                    {principle}
                  </span>
                ))}
              </div>
            </div>

            {/* Interactive Workspace Preview */}
            <div id="your-space" className="vaulty-3d-scene relative">
              <div className="vaulty-3d-stage vaulty-3d-tilt overflow-hidden rounded-xl border border-border bg-surface shadow-fluent-16">
                {/* Preview Top Bar */}
                <div className="flex items-center justify-between border-b border-border-subtle bg-surface-muted/60 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <VaultLogo size={20} className="text-brand" />
                    <span className="text-xs font-semibold text-text-primary">
                      Vaulty Workspace
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-xs text-text-secondary">
                    <LockKeyhole strokeWidth={1.5} className="h-3 w-3 text-success" />
                    AES-256-GCM
                  </span>
                </div>

                {/* Interactive Switcher Tabs */}
                <div
                  role="tablist"
                  aria-label="Workspace preview modules"
                  className="flex items-center gap-1 overflow-x-auto border-b border-border-subtle bg-surface px-3 pt-2 scrollbar-hide"
                >
                  {PREVIEW_TABS.map((tab) => {
                    const active = previewTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPreviewTab(tab.id)}
                        className={cn(
                          "relative whitespace-nowrap px-3 py-2 text-[12px] font-semibold transition-colors",
                          active
                            ? "text-text-primary after:absolute after:inset-x-1.5 after:bottom-0 after:h-[2px] after:bg-brand"
                            : "text-text-muted hover:text-text-primary",
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Preview Body */}
                <div className="p-4 sm:p-5">
                  {previewTab === "overview" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-lg border border-border-subtle bg-surface-muted/50 p-3">
                          <p className="text-xs font-medium text-text-muted">Documents</p>
                          <p className="mt-1 font-mono text-lg font-medium tabular-nums text-text-primary">
                            148
                          </p>
                          <p className="text-xs text-brand">Drive synced</p>
                        </div>
                        <div className="rounded-lg border border-border-subtle bg-surface-muted/50 p-3">
                          <p className="text-xs font-medium text-text-muted">Vault keys</p>
                          <p className="mt-1 font-mono text-lg font-medium tabular-nums text-text-primary">
                            64
                          </p>
                          <p className="text-xs text-text-secondary">Client encrypted</p>
                        </div>
                        <div className="rounded-lg border border-border-subtle bg-surface-muted/50 p-3">
                          <p className="text-xs font-medium text-text-muted">Reminders</p>
                          <p className="mt-1 font-mono text-lg font-medium tabular-nums text-text-primary">
                            3
                          </p>
                          <p className="text-xs text-warning">Due this month</p>
                        </div>
                      </div>

                      <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <FileText strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                            <div>
                              <p className="text-xs font-medium text-text-primary">
                                Health Policy Renewal 2027.pdf
                              </p>
                              <p className="text-xs text-text-muted">Insurance · Summary ready</p>
                            </div>
                          </div>
                          <span className="rounded bg-warning-subtle px-2 py-0.5 font-mono text-xs text-warning">
                            14d left
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Wallet strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                            <div>
                              <p className="text-xs font-medium text-text-primary">
                                Household Wealth Ledger
                              </p>
                              <p className="text-xs text-text-muted">6 active accounts · Synced</p>
                            </div>
                          </div>
                          <span className="font-mono text-xs text-success">Active</span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Users strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                            <div>
                              <p className="text-xs font-medium text-text-primary">
                                Family Read-Only Access
                              </p>
                              <p className="text-xs text-text-muted">
                                Documents and Reminders shared
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs text-text-muted">2 members</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "wealth" && (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-border-subtle bg-surface-muted/50 p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-text-muted">
                            Net position (INR)
                          </span>
                          <span className="font-mono text-xs text-success">
                            Assets 89% · Liabilities 11%
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-2xl font-medium tracking-tight tabular-nums text-text-primary">
                          ₹42,85,400
                        </p>
                        <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-surface">
                          <div className="w-[89%] bg-success" />
                          <div className="w-[11%] bg-danger" />
                        </div>
                      </div>
                      <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle text-xs">
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-text-primary">
                            HDFC Savings Account
                          </span>
                          <span className="font-mono font-medium tabular-nums text-text-primary">
                            ₹14,20,000
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-text-primary">Index Mutual Funds</span>
                          <span className="font-mono font-medium tabular-nums text-success">
                            ₹31,45,400
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-text-primary">
                            Sapphire Credit Card
                          </span>
                          <span className="font-mono font-medium tabular-nums text-danger">
                            -₹2,80,000
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "credentials" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted/50 px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <KeyRound strokeWidth={1.5} className="h-4 w-4 text-brand" />
                          <div>
                            <p className="text-xs font-medium text-text-primary">
                              Zero-knowledge key unlocked
                            </p>
                            <p className="text-xs text-text-muted">
                              Decrypted only in local browser memory
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-text-secondary">600k PBKDF2</span>
                      </div>
                      <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle text-xs">
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div>
                            <p className="font-medium text-text-primary">Primary Netbanking</p>
                            <p className="font-mono text-xs text-text-muted">
                              Cust ID ••••8821 · ATM + UPI PIN
                            </p>
                          </div>
                          <span className="rounded border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-xs text-text-secondary">
                            Bank
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div>
                            <p className="font-medium text-text-primary">2-Step Authenticator</p>
                            <p className="font-mono text-xs font-medium tracking-widest text-brand">
                              482 910
                            </p>
                          </div>
                          <span className="font-mono text-xs text-text-muted">22s</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "notes" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted/50 px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <StickyNote className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                          <span className="text-xs font-semibold text-text-primary">
                            Annual Tax &amp; Renewal Checklist
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-text-muted">
                          Rich · Markdown · Preview
                        </span>
                      </div>
                      <div className="space-y-2 rounded-lg border border-border-subtle p-3.5 text-xs">
                        <div className="flex items-center gap-2.5 text-text-muted line-through">
                          <span className="flex h-4 w-4 items-center justify-center rounded border border-success/40 bg-success-subtle text-success">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                          <span>Scan Form 16 &amp; append insurance receipt</span>
                        </div>
                        <div className="flex items-center gap-2.5 text-text-primary font-medium">
                          <span className="h-4 w-4 rounded border border-border-strong bg-surface" />
                          <span>Verify health policy renewal date (14 Dec)</span>
                        </div>
                        <div className="flex items-center gap-2.5 text-text-primary font-medium">
                          <span className="h-4 w-4 rounded border border-border-strong bg-surface" />
                          <span>Share emergency folder with spouse</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "ai" && (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-border-subtle bg-surface-muted/50 p-3.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-brand">
                          <span className="flex items-center gap-2">
                            <Bot className="h-3.5 w-3.5" />
                            Gemini Interpretation &amp; Chat
                          </span>
                          <span className="font-mono text-[10px] text-success">Date detected</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-text-primary">
                          Your family health policy (#HLT-9042) renews on{" "}
                          <strong className="font-semibold">14 Dec 2026</strong> with a sum insured
                          of ₹15,00,000 and zero co-pay clause.
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface px-2 py-0.5 text-[10px] font-medium text-text-secondary">
                            <FileText className="h-3 w-3 text-brand" />
                            Policy_2026_Schedule.pdf
                          </span>
                          <span className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface px-2 py-0.5 text-[10px] font-medium text-text-secondary">
                            <Camera className="h-3 w-3 text-brand" />
                            Multi-page Scan
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-border-subtle px-3.5 py-2.5 text-[11px] text-text-muted">
                        <span>
                          Gmail, Outlook &amp; @inbound.example.com forwarding + PDF unlock
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-brand">
                          Email Sync
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Preview Bottom Bar */}
                <div className="flex items-center justify-between border-t border-border-subtle bg-surface-muted/40 px-4 py-2.5 text-[11px] text-text-muted">
                  <span className="flex items-center gap-1.5">
                    <Cloud className="h-3.5 w-3.5 text-brand" />
                    Direct Google Drive Storage
                  </span>
                  <span className="font-mono text-[10px]">One-click .zip takeout</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive 3D Functional App Showcase */}
        <section id="ecosystem" className="border-b border-border-subtle bg-surface/35">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-24">
            <div className="flex flex-col justify-between gap-4 pb-10 md:flex-row md:items-end">
              <div>
                <p className="section-eyebrow text-brand">Interactive architecture</p>
                <h2 className="mt-2 text-[2rem] font-medium leading-[1.1] tracking-tight text-text-primary sm:text-[2.5rem]">
                  Every module in motion,{" "}
                  <span className="font-editorial font-normal text-brand">under one roof</span>
                </h2>
              </div>
              <p className="max-w-md text-[14px] leading-relaxed text-text-secondary">
                Inspect workflows across camera perspective scanning, TOTP authentication,
                multi-currency statement parsing, and inbox automation.
              </p>
            </div>

            <Vault3DShowcase />
          </div>
        </section>

        {/* Feature Capabilities Matrix */}
        <section id="features" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-24">
          <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-8 md:flex-row md:items-end">
            <div>
              <p className="section-eyebrow text-brand">System capabilities</p>
              <h2 className="mt-2 text-[2rem] font-medium leading-[1.1] tracking-tight text-text-primary sm:text-[2.5rem]">
                Nine core modules.{" "}
                <span className="font-editorial font-normal text-brand">
                  Zero compromise on custody
                </span>
              </h2>
            </div>
            <p className="max-w-md text-[14px] leading-relaxed text-text-secondary">
              Built for households and individuals who want structured organization without handing
              over plaintext keys or vendor lock-in.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border-subtle md:grid-cols-2 lg:grid-cols-3">
            {capabilities.map(({ number, icon: Icon, title, description, detail, accent }) => (
              <article
                key={number}
                className="flex flex-col justify-between bg-surface p-6 transition-colors hover:bg-surface-muted/35"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium text-text-muted">{number}</span>
                    <Icon className={`h-4 w-4 ${accent}`} strokeWidth={1.5} />
                  </div>
                  <h3 className="mt-5 text-[15px] font-medium tracking-tight text-text-primary">
                    {title}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-text-secondary">
                    {description}
                  </p>
                </div>
                <p className="mt-5 border-t border-border-subtle pt-3 font-mono text-xs leading-relaxed text-text-muted">
                  {detail}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Security & Privacy Dossier */}
        <section id="privacy" className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 md:pb-24">
          <div className="grid grid-cols-1 gap-8 rounded-2xl border border-border bg-surface p-6 shadow-fluent-4 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
            <div>
              <p className="section-eyebrow text-brand">Privacy is an architectural rule</p>
              <h2 className="mt-2 text-[1.9rem] font-medium leading-[1.12] tracking-tight text-text-primary sm:text-[2.4rem]">
                Your records,{" "}
                <span className="font-editorial font-normal text-brand">your sovereign data</span>
              </h2>
              <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-text-secondary">
                Vaulty pairs private Google Drive storage, server-enforced authorization checks,
                client-side envelope encryption, and offline recovery. Plaintext passwords never
                touch the database, and your complete archive exports anytime.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  "Files stored directly in your personal Google Drive",
                  "Credentials encrypted locally with AES-256-GCM",
                  "600,000-round PBKDF2 key derivation + App Lock",
                  "64-char offline recovery key & security questions",
                  "Read-only family sharing with module isolation",
                  "One-click full ZIP takeout with CSV ledgers",
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-2.5 rounded-lg border border-border-subtle bg-surface-muted/40 p-3 text-xs leading-snug text-text-primary"
                  >
                    <Check strokeWidth={1.5} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-surface-elevated">
              <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
                <span className="font-mono text-xs font-medium text-brand">
                  Security specification
                </span>
                <ShieldCheck strokeWidth={1.5} className="h-4 w-4 text-success" />
              </div>
              <dl className="divide-y divide-border-subtle text-xs">
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">Document backend</dt>
                  <dd className="font-mono font-medium text-text-primary">Google Drive</dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">Credential cipher</dt>
                  <dd className="font-mono font-medium text-text-primary">AES-256-GCM</dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">Key derivation</dt>
                  <dd className="font-mono font-medium text-text-primary">PBKDF2 · 600k</dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">Device lock</dt>
                  <dd className="font-mono font-medium text-text-primary">PIN &amp; Passkey</dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">Full export</dt>
                  <dd className="flex items-center gap-1.5 font-mono font-medium text-text-primary">
                    <Download strokeWidth={1.5} className="h-3.5 w-3.5 text-brand" />
                    Offline .zip
                  </dd>
                </div>
              </dl>
              <div className="border-t border-border-subtle bg-surface-muted/40 px-5 py-3.5 text-xs leading-relaxed text-text-muted">
                Document AI processing is strictly user-triggered and private to your authorized
                vault scope.
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-border-subtle bg-surface/60">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center">
            <div>
              <p className="section-eyebrow text-brand">Get started</p>
              <h2 className="mt-1.5 text-[1.9rem] font-medium tracking-tight text-text-primary sm:text-[2.4rem]">
                Keep what matters safe,{" "}
                <span className="font-editorial font-normal text-brand">organized, and yours</span>
              </h2>
            </div>
            <div className="flex flex-col items-start gap-2">
              {cta}
              <p className="text-xs text-text-muted">
                Sign in with Google or magic link to enter your vault
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-subtle bg-surface py-12 text-sm text-text-muted">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="space-y-3">
              <Link href="/" className="group flex items-center gap-2.5">
                <VaultLogo size={24} className="text-brand shrink-0" />
                <span className="text-[15px] font-semibold tracking-tight text-text-primary">
                  Vaulty
                </span>
              </Link>
              <p className="text-xs text-text-secondary leading-relaxed">
                Private personal &amp; family space for documents, credentials, wealth records, and
                deadline reminders.
              </p>
            </div>

            <div>
              <p className="section-eyebrow">Modules</p>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <Link href="/documents" className="hover:text-text-primary transition-colors">
                    Documents &amp; Drive
                  </Link>
                </li>
                <li>
                  <Link href="/credentials" className="hover:text-text-primary transition-colors">
                    Encrypted Credentials
                  </Link>
                </li>
                <li>
                  <Link href="/wealth" className="hover:text-text-primary transition-colors">
                    Wealth Accounts
                  </Link>
                </li>
                <li>
                  <Link href="/email-sync" className="hover:text-text-primary transition-colors">
                    Inbound Forwarding
                  </Link>
                </li>
                <li>
                  <Link href="/notes" className="hover:text-text-primary transition-colors">
                    Notes &amp; Checklists
                  </Link>
                </li>
                <li>
                  <Link href="/reminders" className="hover:text-text-primary transition-colors">
                    Smart Reminders
                  </Link>
                </li>
                <li>
                  <Link href="/family" className="hover:text-text-primary transition-colors">
                    Family Sharing
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="section-eyebrow">Security Architecture</p>
              <ul className="mt-3 space-y-2 text-xs text-text-secondary">
                <li>Envelope Encryption (AES-256-GCM)</li>
                <li>PBKDF2 Key Derivation (600,000 iterations)</li>
                <li>Zero-Knowledge Offline Recovery</li>
                <li>App Lock PIN &amp; Passkey</li>
                <li>One-Click Account Takeout (.zip)</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-border-subtle pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-muted">
            <p className="text-left">© {new Date().getFullYear()} Vaulty. All rights reserved.</p>
            <p className="text-right">
              Built by{" "}
              <a
                href="https://mnilay.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-text-primary underline decoration-border underline-offset-4 transition-colors hover:text-brand"
              >
                Nilay Mehta
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
