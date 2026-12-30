"use client";

import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Bot,
  Check,
  Cloud,
  Cpu,
  Download,
  FileText,
  Heart,
  Lock,
  LockKeyhole,
  Mail,
  MessageSquare,
  Plug,
  Search,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";

import { SignInButton } from "@/components/auth/SignInButton";
import { VaultLogo } from "@/components/icons/VaultLogo";
import { ScrollStage } from "@/components/landing/ScrollStage";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

type PreviewTab =
  "agent" | "dashboard" | "documents" | "wealth" | "credentials" | "reminders" | "notes";

const CAPABILITY_ITEMS = [
  { number: "01", icon: FileText, key: "documents" },
  { number: "02", icon: Lock, key: "credentials" },
  { number: "03", icon: Wallet, key: "wealth" },
  { number: "04", icon: StickyNote, key: "notes" },
  { number: "05", icon: BellRing, key: "reminders" },
  { number: "06", icon: Bot, key: "agent" },
  { number: "07", icon: MessageSquare, key: "aiChatMcp" },
  { number: "08", icon: Mail, key: "emailSync" },
  { number: "09", icon: Users, key: "family" },
  { number: "10", icon: Search, key: "search" },
] as const;

const PRINCIPLE_KEYS = ["p1", "p2", "p3", "p4"] as const;

const PREVIEW_TABS: { id: PreviewTab; labelKey: TranslationKey }[] = [
  { id: "agent", labelKey: K.landing.preview.tabs.agent },
  { id: "dashboard", labelKey: K.landing.preview.tabs.dashboard },
  { id: "documents", labelKey: K.landing.preview.tabs.documents },
  { id: "wealth", labelKey: K.landing.preview.tabs.wealth },
  { id: "credentials", labelKey: K.landing.preview.tabs.credentials },
  { id: "reminders", labelKey: K.landing.preview.tabs.reminders },
  { id: "notes", labelKey: K.landing.preview.tabs.notes },
];

export default function LandingPage() {
  const { data: session, status } = useSession();
  const { t, dict } = useTranslation();
  const [previewTab, setPreviewTab] = useState<PreviewTab>("agent");
  const [activeCapabilityIdx, setActiveCapabilityIdx] = useState(0);
  const [heroTilt, setHeroTilt] = useState({ rx: 3, ry: -5 });
  const [motionPaused, setMotionPaused] = useState(false);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const isLoggedIn = !!session?.user;

  useEffect(() => {
    if (
      typeof CSS !== "undefined" &&
      CSS.supports("animation-timeline", "scroll()") &&
      CSS.supports("animation-range", "0% 100%")
    ) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const updateProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      progressBarRef.current?.style.setProperty("--scroll-progress", ratio.toFixed(4));
    };

    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    return () => window.removeEventListener("scroll", updateProgress);
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width - 0.5;
    const yRatio = (e.clientY - rect.top) / rect.height - 0.5;
    setHeroTilt({
      rx: Math.round((3 - yRatio * 8) * 10) / 10,
      ry: Math.round((-5 + xRatio * 10) * 10) / 10,
    });
  };

  const resetHeroTilt = () => {
    setHeroTilt({ rx: 3, ry: -5 });
  };

  const capabilities = CAPABILITY_ITEMS.map((item) => {
    const copy = dict.landing.capabilities.items[item.key];
    return {
      number: item.number,
      icon: item.icon,
      title: copy.title,
      description: copy.description,
      detail: copy.details
        .flatMap((d) => d.split("·"))
        .map((part) => part.trim())
        .filter(Boolean),
    };
  });
  const principles = PRINCIPLE_KEYS.map((key) => dict.landing.principles[key]);

  const activeCap = capabilities[activeCapabilityIdx] ?? capabilities[0];
  const ActiveIcon = activeCap.icon;
  const activeDetailItems = activeCap.detail;
  const isActiveCore = activeCapabilityIdx < 5;

  const cta = isLoggedIn ? (
    <Link href="/dashboard" className="btn btn-primary h-11 px-5 text-sm">
      {t(K.landing.openVault)} <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
    </Link>
  ) : (
    <SignInButton />
  );

  return (
    <div className="relative min-h-screen bg-background text-text-primary">
      {/* Native Scroll-Driven Progress Rail */}
      <div
        ref={progressBarRef}
        aria-hidden="true"
        className="vaulty-scroll-progress pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 bg-brand"
      />

      <header className="command-bar sticky top-0 z-40">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Vaulty home">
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
              {t(K.landing.navWorkspace)}
            </a>
            <a href="#ai-agent" className="transition-colors hover:text-text-primary">
              {t(K.landing.navAi)}
            </a>
            <a href="#ecosystem" className="transition-colors hover:text-text-primary">
              {t(K.landing.navModules)}
            </a>
            <a href="#features" className="transition-colors hover:text-text-primary">
              {t(K.landing.capabilities.eyebrow)}
            </a>
            <a href="#privacy" className="transition-colors hover:text-text-primary">
              {t(K.landing.navArchitecture)}
            </a>
            <Link
              href="/demo"
              className="inline-flex items-center gap-1.5 text-brand transition-colors hover:text-brand-hover"
            >
              {t(K.landing.navLiveDemo)} <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link href="/demo" className="btn btn-secondary h-9 px-3 text-xs font-medium md:hidden">
              {t(K.landing.navDemo)}
            </Link>
            <ThemeToggle />
            {isLoggedIn ? (
              <Link href="/dashboard" className="btn btn-secondary h-9 px-3.5 text-xs font-medium">
                {t(K.landing.openVaultShort)} <ArrowRight strokeWidth={1.5} className="h-4 w-4" />
              </Link>
            ) : status !== "loading" ? (
              <Link
                href="/auth/signin"
                className="px-2 py-1 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary"
              >
                {t(K.auth.signIn)}
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero Section */}
        <section className="border-b border-border-subtle">
          <div className="vaulty-hero-handoff mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1fr_1fr]">
            <div className="max-w-xl">
              <h1 className="text-[2.5rem] font-medium leading-[1.06] tracking-[-0.03em] text-text-primary sm:text-[2.75rem]">
                {t(K.landing.heroTitleA)}{" "}
                <span className="font-editorial font-normal text-brand">
                  {t(K.landing.heroTitleB)}
                </span>
              </h1>

              <p className="mt-5 max-w-lg text-[15px] leading-[1.7] text-text-secondary">
                {t(K.landing.heroSubtitle)}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                {cta}
                <Link href="/demo" className="btn btn-secondary h-11 px-4 text-sm font-medium">
                  {t(K.landing.tryInteractiveDemo)}
                </Link>
                <a
                  href="#ecosystem"
                  className="inline-flex h-11 items-center gap-1.5 px-2 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary"
                >
                  {t(K.landing.exploreModules)}{" "}
                  <ArrowDownRight strokeWidth={1.5} className="h-4 w-4" />
                </a>
              </div>

              <div
                className="mt-8 grid grid-cols-1 gap-x-6 gap-y-2 border-t border-border-subtle pt-5 sm:grid-cols-2"
                aria-label="Product principles"
              >
                {principles.map((principle) => (
                  <span
                    key={principle}
                    className="inline-flex items-center gap-2 text-xs font-medium text-text-secondary"
                  >
                    <Check className="h-4 w-4 shrink-0 text-success" strokeWidth={1.5} />
                    {principle}
                  </span>
                ))}
              </div>
            </div>

            {/* Interactive 3D Workspace Preview */}
            <div
              id="your-space"
              className="vaulty-3d-scene relative scroll-mt-24"
              onMouseMove={handleHeroMouseMove}
              onMouseLeave={resetHeroTilt}
            >
              <div
                className="vaulty-3d-stage overflow-hidden rounded-2xl border border-border bg-surface shadow-fluent-16"
                style={{
                  transform: `rotateX(${heroTilt.rx}deg) rotateY(${heroTilt.ry}deg)`,
                }}
              >
                {/* Preview Top Bar */}
                <div className="flex items-center justify-between border-b border-border-subtle bg-surface-muted/60 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <VaultLogo size={20} className="text-brand" />
                    <span className="text-xs font-medium text-text-primary">
                      {t(K.landing.preview.workspaceTitle)}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-text-secondary">
                    <LockKeyhole strokeWidth={1.5} className="h-4 w-4 text-success" />
                    AES-256-GCM
                  </span>
                </div>

                {/* Module Tabs matching exact 5 app modules */}
                <div
                  role="tablist"
                  aria-label="Workspace preview modules"
                  className="scrollbar-hide flex items-center gap-1 overflow-x-auto border-b border-border-subtle bg-surface px-3 pt-2"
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
                          "relative whitespace-nowrap px-3 py-2 text-xs font-medium transition-colors",
                          active
                            ? "text-text-primary after:absolute after:inset-x-1.5 after:bottom-0 after:h-0.5 after:bg-brand"
                            : "text-text-muted hover:text-text-primary",
                        )}
                      >
                        {t(tab.labelKey)}
                      </button>
                    );
                  })}
                </div>

                {/* Preview Body */}
                <div className="p-4 sm:p-5">
                  {previewTab === "agent" && (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-brand/25 bg-brand-subtle/30 p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                            <Cpu className="h-3.5 w-3.5 text-brand" />
                            {t(K.landing.preview.agent.mission)}
                          </span>
                          <span className="font-mono text-[11px] text-success">
                            {t(K.landing.preview.agent.toolsMeta)}
                          </span>
                        </div>
                        <div className="mt-2 space-y-1 font-mono text-[11px] text-text-secondary">
                          <p>{t(K.landing.preview.agent.step1)}</p>
                          <p>{t(K.landing.preview.agent.step2)}</p>
                          <p>{t(K.landing.preview.agent.step3)}</p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-border-subtle bg-surface-muted/40 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-text-primary">
                            {t(K.landing.preview.agent.confirmTitle)}
                          </span>
                          <span className="rounded border border-warning/30 bg-warning/10 px-2 py-0.5 font-mono text-[10px] text-warning">
                            {t(K.landing.preview.agent.needsApproval)}
                          </span>
                        </div>
                        <p className="mt-1 text-text-muted">
                          {t(K.landing.preview.agent.confirmBody)}
                        </p>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-success/25 bg-success/5 px-3 py-2 text-[11px] text-text-secondary">
                        <span className="inline-flex items-center gap-1.5 font-medium text-success">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {t(K.landing.preview.agent.boundaryTitle)}
                        </span>
                        <span className="font-mono text-text-muted">
                          {t(K.landing.preview.agent.boundaryHint)}
                        </span>
                      </div>
                    </div>
                  )}

                  {previewTab === "dashboard" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-xl border border-border-subtle bg-surface-muted/50 p-3">
                          <p className="text-xs text-text-muted">
                            {t(K.landing.preview.dashboard.documents)}
                          </p>
                          <p className="mt-1 font-mono text-lg font-medium tabular-nums text-text-primary">
                            148
                          </p>
                          <p className="text-xs text-brand">
                            {t(K.landing.preview.dashboard.driveSynced)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border-subtle bg-surface-muted/50 p-3">
                          <p className="text-xs text-text-muted">
                            {t(K.landing.preview.dashboard.credentials)}
                          </p>
                          <p className="mt-1 font-mono text-lg font-medium tabular-nums text-text-primary">
                            64
                          </p>
                          <p className="text-xs text-text-secondary">
                            {t(K.landing.preview.dashboard.clientEncrypted)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border-subtle bg-surface-muted/50 p-3">
                          <p className="text-xs text-text-muted">
                            {t(K.landing.preview.dashboard.reminders)}
                          </p>
                          <p className="mt-1 font-mono text-lg font-medium tabular-nums text-text-primary">
                            3
                          </p>
                          <p className="text-xs text-warning">
                            {t(K.landing.preview.dashboard.dueThisMonth)}
                          </p>
                        </div>
                      </div>

                      <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <FileText strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                            <div>
                              <p className="text-xs font-medium text-text-primary">
                                Health Policy Renewal 2027.pdf
                              </p>
                              <p className="text-xs text-text-muted">
                                {t(K.landing.preview.dashboard.docSummary)}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs tabular-nums text-warning">
                            {t(K.landing.preview.dashboard.daysLeft, { count: 14 })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Wallet strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                            <div>
                              <p className="text-xs font-medium text-text-primary">
                                Household Wealth Ledger
                              </p>
                              <p className="text-xs text-text-muted">
                                {t(K.landing.preview.dashboard.wealthLedger)}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs text-success">
                            {t(K.landing.preview.dashboard.active)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Users strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                            <div>
                              <p className="text-xs font-medium text-text-primary">
                                {t(K.landing.preview.dashboard.familyAccess)}
                              </p>
                              <p className="text-xs text-text-muted">
                                {t(K.landing.preview.dashboard.familyAccessHint)}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs tabular-nums text-text-muted">
                            {t(K.landing.preview.dashboard.members, { count: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "documents" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-muted/50 px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <FileText strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                          <div>
                            <p className="text-xs font-medium text-text-primary">
                              {t(K.landing.preview.documents.headerTitle)}
                            </p>
                            <p className="text-xs text-text-muted">
                              {t(K.landing.preview.documents.headerHint)}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-success">
                          {t(K.landing.preview.documents.synced)}
                        </span>
                      </div>
                      <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle text-xs">
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-text-primary">
                            Health_Policy_2027.pdf
                          </span>
                          <span className="font-mono text-success">
                            {t(K.landing.preview.documents.completed)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-text-primary">Form_16_AY26.pdf</span>
                          <span className="font-mono text-text-muted">
                            {t(K.landing.preview.documents.taxFolder)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-text-primary">
                            Passport_Renewal.pdf
                          </span>
                          <span className="font-mono text-brand">
                            {t(K.landing.preview.documents.dateDetected)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "wealth" && (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-border-subtle bg-surface-muted/50 p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-text-muted">
                            {t(K.landing.preview.wealth.netWorth)}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-success">
                            {t(K.landing.preview.wealth.assetsLiabilities)}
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
                      <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle text-xs">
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
                      <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-muted/50 px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Lock strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                          <div>
                            <p className="text-xs font-medium text-text-primary">
                              {t(K.landing.preview.credentials.unlockedTitle)}
                            </p>
                            <p className="text-xs text-text-muted">
                              {t(K.landing.preview.credentials.unlockedHint)}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-text-secondary">600k PBKDF2</span>
                      </div>
                      <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle text-xs">
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div>
                            <p className="font-medium text-text-primary">HDFC Netbanking</p>
                            <p className="font-mono text-xs text-text-muted">
                              Cust ID ••••8821 · ATM and UPI PIN
                            </p>
                          </div>
                          <span className="font-mono text-xs text-text-secondary">
                            {t(K.landing.preview.credentials.bankPass)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div>
                            <p className="font-medium text-text-primary">GitHub Primary</p>
                            <p className="font-mono text-xs font-medium tracking-widest tabular-nums text-brand">
                              482 910
                            </p>
                          </div>
                          <span className="font-mono text-xs tabular-nums text-text-muted">
                            22s
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "reminders" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-muted/50 px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <BellRing strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />
                          <div>
                            <p className="text-xs font-medium text-text-primary">
                              {t(K.landing.preview.reminders.title)}
                            </p>
                            <p className="text-xs text-text-muted">
                              {t(K.landing.preview.reminders.hint)}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs tabular-nums text-warning">
                          {t(K.landing.preview.reminders.due, { count: 2 })}
                        </span>
                      </div>
                      <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle text-xs">
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-text-primary">
                            Sapphire Credit Card due
                          </span>
                          <span className="font-mono text-warning">
                            {t(K.landing.preview.reminders.dueTomorrow)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <span className="font-medium text-text-primary">
                            Health Policy renewal
                          </span>
                          <span className="font-mono text-text-muted">
                            {t(K.landing.preview.reminders.inDays, { count: 14 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "notes" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-muted/50 px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <StickyNote className="h-4 w-4 text-text-secondary" strokeWidth={1.5} />
                          <span className="text-xs font-medium text-text-primary">
                            {t(K.landing.preview.notes.title)}
                          </span>
                        </div>
                        <span className="font-mono text-xs text-text-muted">
                          {t(K.landing.preview.notes.formatHint)}
                        </span>
                      </div>
                      <div className="space-y-2 rounded-xl border border-border-subtle p-4 text-xs">
                        <div className="flex items-center gap-2.5 text-text-muted line-through">
                          <span className="flex h-4 w-4 items-center justify-center rounded border border-success/40 bg-success-subtle text-success">
                            <Check className="h-3 w-3" strokeWidth={1.5} />
                          </span>
                          <span>{t(K.landing.preview.notes.item1)}</span>
                        </div>
                        <div className="flex items-center gap-2.5 font-medium text-text-primary">
                          <span className="h-4 w-4 rounded border border-border bg-surface" />
                          <span>{t(K.landing.preview.notes.item2)}</span>
                        </div>
                        <div className="flex items-center gap-2.5 font-medium text-text-primary">
                          <span className="h-4 w-4 rounded border border-border bg-surface" />
                          <span>{t(K.landing.preview.notes.item3)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Preview Bottom Bar */}
                <div className="flex items-center justify-between border-t border-border-subtle bg-surface-muted/40 px-4 py-2.5 text-xs text-text-muted">
                  <span className="flex items-center gap-1.5">
                    <Cloud className="h-4 w-4 text-brand" strokeWidth={1.5} />
                    {t(K.landing.preview.bottomBar.driveStorage)}
                  </span>
                  <span className="font-mono text-xs">
                    {t(K.landing.preview.bottomBar.takeout)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* AI, Autonomous Agent & MCP Spotlight */}
        <section
          id="ai-agent"
          className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 md:py-20"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-8 md:flex-row md:items-end">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-brand">
                <Sparkles className="h-3.5 w-3.5" />
                {t(K.landing.aiShowcase.eyebrow)}
              </p>
              <h2 className="mt-2 text-[1.9rem] font-medium leading-[1.12] tracking-tight text-text-primary sm:text-[2.4rem]">
                {t(K.landing.aiShowcase.titleA)}{" "}
                <span className="font-editorial font-normal text-brand">
                  {t(K.landing.aiShowcase.titleB)}
                </span>
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-text-secondary">
              {t(K.landing.aiShowcase.subtitle)}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            {[
              {
                icon: Bot,
                title: t(K.landing.aiShowcase.cards.agentTitle),
                body: t(K.landing.aiShowcase.cards.agentBody),
                meta: t(K.landing.aiShowcase.cards.agentMeta),
              },
              {
                icon: Cpu,
                title: t(K.landing.aiShowcase.cards.missionsTitle),
                body: t(K.landing.aiShowcase.cards.missionsBody),
                meta: t(K.landing.aiShowcase.cards.missionsMeta),
              },
              {
                icon: Plug,
                title: t(K.landing.aiShowcase.cards.mcpTitle),
                body: t(K.landing.aiShowcase.cards.mcpBody),
                meta: t(K.landing.aiShowcase.cards.mcpMeta),
              },
              {
                icon: Search,
                title: t(K.landing.aiShowcase.cards.ocrTitle),
                body: t(K.landing.aiShowcase.cards.ocrBody),
                meta: t(K.landing.aiShowcase.cards.ocrMeta),
              },
            ].map(({ icon: CardIcon, title, body, meta }) => (
              <div
                key={title}
                className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 transition-colors hover:border-brand/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-brand/25 bg-brand-subtle text-brand">
                      <CardIcon className="h-4 w-4" strokeWidth={1.6} />
                    </span>
                    <span className="font-mono text-[11px] text-text-muted">{meta}</span>
                  </div>
                  <h3 className="mt-4 text-base font-medium tracking-tight text-text-primary">
                    {title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-text-secondary sm:text-[13px]">
                    {body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Scroll-Driven 3D 5-Module Product Tour */}
        <ScrollStage
          motionPaused={motionPaused}
          onToggleMotion={() => setMotionPaused((p) => !p)}
        />

        {/* Interactive Capabilities Explorer */}
        <section
          id="features"
          className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 md:py-24"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-8 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium text-text-muted">
                {t(K.landing.capabilities.eyebrow)}
              </p>
              <h2 className="mt-2 text-[2rem] font-medium leading-[1.1] tracking-tight text-text-primary sm:text-[2.5rem]">
                {t(K.landing.capabilities.titleA)}{" "}
                <span className="font-editorial font-normal text-brand">
                  {t(K.landing.capabilities.titleB)}
                </span>
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-text-secondary">
              {t(K.landing.capabilities.subtitle)}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 overflow-hidden rounded-2xl border border-border bg-surface lg:grid-cols-[320px_1fr]">
            {/* Left Index Rail */}
            <div
              role="tablist"
              aria-label={t(K.landing.capabilities.ariaLabel)}
              className="divide-y divide-border-subtle border-b border-border-subtle bg-surface-muted/30 lg:border-b-0 lg:border-r"
            >
              {capabilities.map(({ number, icon: Icon, title }, index) => {
                const selected = index === activeCapabilityIdx;
                return (
                  <button
                    key={number}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="capability-showcase-panel"
                    onClick={() => setActiveCapabilityIdx(index)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors",
                      selected
                        ? "bg-surface text-text-primary shadow-[inset_3px_0_0_var(--color-brand)]"
                        : "text-text-secondary hover:bg-surface/60 hover:text-text-primary",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          "font-mono text-[11px] tabular-nums",
                          selected ? "font-semibold text-brand" : "text-text-muted",
                        )}
                      >
                        {number}
                      </span>
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          selected ? "text-brand" : "text-text-muted",
                        )}
                        strokeWidth={1.5}
                      />
                      <span className="truncate text-[13px] font-medium">{title}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-text-muted">
                      {index < 5 ? t(K.landing.capabilities.core) : t(K.landing.capabilities.tool)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right Detail Showcase */}
            <div
              id="capability-showcase-panel"
              role="tabpanel"
              className="flex flex-col justify-between p-6 sm:p-10"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface-muted/60 px-3 py-1 font-mono text-[11px] text-text-secondary">
                    <ActiveIcon className="h-3.5 w-3.5 text-brand" strokeWidth={1.5} />
                    <span>
                      {activeCap.number} ·{" "}
                      {isActiveCore
                        ? t(K.landing.capabilities.coreModule)
                        : t(K.landing.capabilities.supportingTool)}
                    </span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveCapabilityIdx(
                          (prev) => (prev - 1 + capabilities.length) % capabilities.length,
                        )
                      }
                      aria-label={t(K.landing.capabilities.prevAria)}
                      className="rounded-md border border-border-subtle px-2.5 py-1 text-xs text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary"
                    >
                      {t(K.landing.capabilities.prev)}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveCapabilityIdx((prev) => (prev + 1) % capabilities.length)
                      }
                      aria-label={t(K.landing.capabilities.nextAria)}
                      className="rounded-md border border-border-subtle px-2.5 py-1 text-xs text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary"
                    >
                      {t(K.landing.capabilities.next)}
                    </button>
                  </div>
                </div>

                <h3 className="mt-6 text-2xl font-medium tracking-tight text-text-primary sm:text-3xl">
                  {activeCap.title}
                </h3>

                <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-secondary sm:text-[15px]">
                  {activeCap.description}
                </p>

                <ul className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeDetailItems.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2.5 rounded-lg border border-border-subtle bg-surface-muted/40 px-3.5 py-2.5 text-xs font-medium text-text-primary"
                    >
                      <Check className="h-3.5 w-3.5 shrink-0 text-success" strokeWidth={1.75} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-5">
                <span className="font-mono text-xs text-text-muted">
                  {t(K.landing.capabilities.includedNote)}
                </span>
                <Link href="/demo" className="btn btn-secondary h-9 px-3.5 text-xs font-medium">
                  {t(K.landing.capabilities.tryInDemo)}
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Security & Privacy Dossier */}
        <section
          id="privacy"
          className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6 md:pb-24"
        >
          <div className="vaulty-scroll-dossier grid grid-cols-1 gap-8 rounded-2xl border border-border bg-surface p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
            <div>
              <p className="text-xs font-medium text-text-muted">{t(K.landing.security.eyebrow)}</p>
              <h2 className="mt-2 text-[1.9rem] font-medium leading-[1.12] tracking-tight text-text-primary sm:text-[2.4rem]">
                {t(K.landing.security.titleA)}{" "}
                <span className="font-editorial font-normal text-brand">
                  {t(K.landing.security.titleB)}
                </span>
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-secondary">
                {t(K.landing.security.paragraph)}
              </p>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  t(K.landing.security.bullets.b1),
                  t(K.landing.security.bullets.b2),
                  t(K.landing.security.bullets.b3),
                  t(K.landing.security.bullets.b4),
                  t(K.landing.security.bullets.b5),
                  t(K.landing.security.bullets.b6),
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-muted/40 p-3 text-xs leading-snug text-text-primary"
                  >
                    <Check strokeWidth={1.5} className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-surface-elevated">
              <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
                <span className="font-mono text-xs font-medium text-text-primary">
                  {t(K.landing.security.specTitle)}
                </span>
                <ShieldCheck strokeWidth={1.5} className="h-4 w-4 text-success" />
              </div>
              <dl className="divide-y divide-border-subtle text-xs">
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">{t(K.landing.security.documentBackend)}</dt>
                  <dd className="font-mono font-medium text-text-primary">Google Drive</dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">{t(K.landing.security.credentialCipher)}</dt>
                  <dd className="font-mono font-medium text-text-primary">AES-256-GCM</dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">{t(K.landing.security.keyDerivation)}</dt>
                  <dd className="font-mono font-medium tabular-nums text-text-primary">
                    PBKDF2 · 600,000
                  </dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">{t(K.landing.security.deviceLock)}</dt>
                  <dd className="font-mono font-medium text-text-primary">
                    {t(K.landing.security.deviceLockValue)}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">{t(K.landing.security.aiMcpBoundary)}</dt>
                  <dd className="font-mono font-medium text-text-primary">
                    {t(K.landing.security.aiMcpBoundaryValue)}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="text-text-muted">{t(K.landing.security.fullExport)}</dt>
                  <dd className="flex items-center gap-1.5 font-mono font-medium text-text-primary">
                    <Download strokeWidth={1.5} className="h-4 w-4 text-brand" />
                    {t(K.landing.security.offlineZip)}
                  </dd>
                </div>
              </dl>
              <div className="border-t border-border-subtle bg-surface-muted/40 px-5 py-3.5 text-xs leading-relaxed text-text-muted">
                {t(K.landing.security.specNote)}
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-border-subtle bg-surface/60">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-medium text-text-muted">{t(K.landing.cta.eyebrow)}</p>
              <h2 className="mt-1.5 text-[1.9rem] font-medium tracking-tight text-text-primary sm:text-[2.4rem]">
                {t(K.landing.cta.titleA)}{" "}
                <span className="font-editorial font-normal text-brand">
                  {t(K.landing.cta.titleB)}
                </span>
              </h2>
            </div>
            <div className="flex flex-col items-start gap-2">
              <div className="flex flex-wrap items-center gap-3">
                {cta}
                <Link href="/demo" className="btn btn-secondary h-11 px-4 text-sm font-medium">
                  {t(K.landing.tryInteractiveDemo)}
                </Link>
              </div>
              <p className="text-xs text-text-muted">{t(K.landing.cta.hint)}</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border-subtle bg-surface py-6 text-xs text-text-muted">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <VaultLogo size={20} className="shrink-0 text-brand" />
            <p>{t(K.shell.footer.rights, { year: new Date().getFullYear() })}</p>
          </div>
          <p>
            {t(K.shell.footer.madeWith)}{" "}
            <Heart className="mx-0.5 inline-block h-3.5 w-3.5 fill-rose-500 text-rose-500 align-text-bottom" />{" "}
            {t(K.shell.footer.by)}{" "}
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
      </footer>
    </div>
  );
}
