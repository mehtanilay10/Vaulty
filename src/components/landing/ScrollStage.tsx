"use client";

import {
  Bell,
  BellRing,
  Calendar,
  Camera,
  Check,
  Cloud,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  Gem,
  Key,
  KeyRound,
  List,
  Lock,
  Mail,
  Pause,
  Pin,
  Play,
  Plus,
  ScanText,
  Search,
  ShieldCheck,
  StickyNote,
  TrendingUp,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { K, type TranslationKey, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

type ModuleId = "documents" | "wealth" | "credentials" | "reminders" | "notes";

interface ChapterMeta {
  id: ModuleId;
  num: string;
  nameKey: TranslationKey;
  icon: React.ElementType;
  accentClass: string;
}

const CHAPTERS: ChapterMeta[] = [
  {
    id: "documents",
    num: "01",
    nameKey: K.nav.documents,
    icon: FileText,
    accentClass: "text-brand",
  },
  {
    id: "wealth",
    num: "02",
    nameKey: K.nav.wealth,
    icon: Wallet,
    accentClass: "text-emerald-600 dark:text-emerald-400",
  },
  {
    id: "credentials",
    num: "03",
    nameKey: K.nav.credentials,
    icon: Lock,
    accentClass: "text-brand",
  },
  {
    id: "reminders",
    num: "04",
    nameKey: K.nav.reminders,
    icon: BellRing,
    accentClass: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "notes",
    num: "05",
    nameKey: K.nav.notes,
    icon: StickyNote,
    accentClass: "text-teal-600 dark:text-teal-400",
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function ScrollStage({
  motionPaused: controlledPaused,
  onToggleMotion,
}: {
  motionPaused?: boolean;
  onToggleMotion?: () => void;
} = {}) {
  const trackRef = useRef<HTMLElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const targetProgressRef = useRef(0);
  const smoothProgressRef = useRef(0);
  const targetPointerRef = useRef({ x: 0, y: 0 });
  const smoothPointerRef = useRef({ x: 0, y: 0 });

  const [activeChapter, setActiveChapter] = useState(0);
  const [internalPaused, setInternalPaused] = useState(false);
  const motionPaused = controlledPaused ?? internalPaused;
  const toggleMotion = onToggleMotion ?? (() => setInternalPaused((p) => !p));
  const [reducedMotion, setReducedMotion] = useState(false);

  // Interactive micro-states authentic to each real module
  const [wealthCurrency, setWealthCurrency] = useState<"INR" | "EUR">("INR");
  const [credTab, setCredTab] = useState<"account" | "bank" | "authenticator">("account");
  const [revealSecret, setRevealSecret] = useState(false);
  const [totpTick, setTotpTick] = useState(24);
  const [reminderView, setReminderView] = useState<"list" | "calendar">("list");
  const [noteMode, setNoteMode] = useState<"rich" | "markdown" | "preview">("rich");
  const [checklist, setChecklist] = useState([true, false, false]);
  const { t, dict } = useTranslation();

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (motionPaused || reducedMotion) return;
    const id = window.setInterval(() => {
      setTotpTick((prev) => (prev <= 1 ? 30 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [motionPaused, reducedMotion]);

  useEffect(() => {
    const computeScrollTarget = () => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      targetProgressRef.current = clamp(-rect.top / scrollable, 0, 1);
    };

    computeScrollTarget();
    window.addEventListener("scroll", computeScrollTarget, { passive: true });
    window.addEventListener("resize", computeScrollTarget, { passive: true });

    const container = stageContainerRef.current;
    const sceneEls = CHAPTERS.map(
      (_, idx) => container?.querySelector<HTMLDivElement>(`[data-stage-scene="${idx}"]`) ?? null,
    );
    const headerEls = CHAPTERS.map(
      (_, idx) => container?.querySelector<HTMLDivElement>(`[data-stage-header="${idx}"]`) ?? null,
    );
    const cardsEls = CHAPTERS.map(
      (_, idx) => container?.querySelector<HTMLDivElement>(`[data-stage-cards="${idx}"]`) ?? null,
    );
    const floatEls = CHAPTERS.map(
      (_, idx) => container?.querySelector<HTMLDivElement>(`[data-stage-float="${idx}"]`) ?? null,
    );

    let rafId = 0;
    let lastChapter = -1;

    const tick = () => {
      const isDesktop = window.innerWidth >= 1024;
      const instant = reducedMotion || motionPaused;

      if (instant) {
        smoothProgressRef.current = targetProgressRef.current;
        smoothPointerRef.current.x = 0;
        smoothPointerRef.current.y = 0;
      } else {
        smoothProgressRef.current += (targetProgressRef.current - smoothProgressRef.current) * 0.11;
        smoothPointerRef.current.x +=
          (targetPointerRef.current.x - smoothPointerRef.current.x) * 0.1;
        smoothPointerRef.current.y +=
          (targetPointerRef.current.y - smoothPointerRef.current.y) * 0.1;
      }

      const p = smoothProgressRef.current;
      const ptr = smoothPointerRef.current;

      const nearest = clamp(Math.round(p * (CHAPTERS.length - 1)), 0, CHAPTERS.length - 1);
      if (nearest !== lastChapter) {
        lastChapter = nearest;
        setActiveChapter(nearest);
      }

      if (isDesktop && !reducedMotion) {
        const step = 1 / (CHAPTERS.length - 1); // 0.25 across 5 modules
        CHAPTERS.forEach((_, idx) => {
          const sceneEl = sceneEls[idx];
          if (!sceneEl) return;

          const center = idx * step;
          // Normalize so d = +/-1 is the adjacent chapter center
          const d = clamp((p - center) / step, -1.5, 1.5);
          const absD = Math.abs(d);

          // Crisp cross-swap: outgoing module clears completely by d = +/-0.52
          const opacity = clamp(1 - (absD - 0.14) / 0.36, 0, 1);

          // 3D orbital entry & exit
          const rx = absD * 24 + 3 - ptr.y * 8;
          const ry = -d * 58 - 3 + ptr.x * 10;
          const rz = -d * 6.5;
          const tz = 32 - absD * 270;
          const tx = -d * 104;
          const ty = -d * 52;
          const sc = 1.02 - absD * 0.24;

          sceneEl.style.opacity = opacity.toFixed(3);
          sceneEl.style.visibility = opacity > 0.02 ? "visible" : "hidden";
          sceneEl.style.zIndex = String(Math.round(opacity * 20));
          sceneEl.style.pointerEvents = opacity > 0.65 ? "auto" : "none";
          sceneEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

          // Top CommandBar / Header layer lifts along Z during scroll motion
          const headerEl = headerEls[idx];
          if (headerEl) {
            const hx = d * -14;
            const hy = d * -20;
            const hz = 18 + absD * 52;
            headerEl.style.transform = `translate3d(${hx.toFixed(1)}px, ${hy.toFixed(1)}px, ${hz.toFixed(1)}px)`;
          }

          // Inner cards/workspace body glide and tilt subtly in 3D depth on scroll
          const cardsEl = cardsEls[idx];
          if (cardsEl) {
            const cy = d * -14;
            const cz = 10 + (1 - clamp(absD, 0, 1)) * 16;
            const crx = d * -4.5;
            cardsEl.style.transform = `translate3d(0px, ${cy.toFixed(1)}px, ${cz.toFixed(1)}px) rotateX(${crx.toFixed(2)}deg)`;
          }

          // Floating focal accent sheet sweeps diagonally in Z-space
          const floatEl = floatEls[idx];
          if (floatEl) {
            const fz = 56 + absD * 96;
            const fx = d * 48;
            const fy = d * -30;
            const fry = d * 18;
            floatEl.style.transform = `translate3d(${fx.toFixed(1)}px, ${fy.toFixed(1)}px, ${fz.toFixed(1)}px) rotateY(${fry.toFixed(2)}deg)`;
          }
        });
      } else {
        CHAPTERS.forEach((_, idx) => {
          const sceneEl = sceneEls[idx];
          if (sceneEl) {
            sceneEl.style.opacity = "";
            sceneEl.style.visibility = "";
            sceneEl.style.zIndex = "";
            sceneEl.style.pointerEvents = "";
            sceneEl.style.transform = "";
          }
          const headerEl = headerEls[idx];
          if (headerEl) headerEl.style.transform = "";
          const cardsEl = cardsEls[idx];
          if (cardsEl) cardsEl.style.transform = "";
          const floatEl = floatEls[idx];
          if (floatEl) floatEl.style.transform = "";
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", computeScrollTarget);
      window.removeEventListener("resize", computeScrollTarget);
    };
  }, [motionPaused, reducedMotion]);

  const jumpToChapter = (idx: number) => {
    setActiveChapter(idx);
    const el = trackRef.current;
    if (!el) return;
    if (window.innerWidth < 1024) {
      const mobileCard = document.getElementById(`vaulty-mobile-chapter-${idx}`);
      mobileCard?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      return;
    }
    const trackTop = el.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetY = trackTop + (idx / (CHAPTERS.length - 1)) * scrollable;
    window.scrollTo({
      top: targetY,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || motionPaused) return;
    const rect = e.currentTarget.getBoundingClientRect();
    targetPointerRef.current = {
      x: (e.clientX - rect.left) / rect.width - 0.5,
      y: (e.clientY - rect.top) / rect.height - 0.5,
    };
  };

  const handlePointerLeave = () => {
    targetPointerRef.current = { x: 0, y: 0 };
  };

  const chapters = CHAPTERS.map((ch) => {
    const copy = dict.landing.tour.chapters[ch.id];
    const name = t(ch.nameKey);
    return {
      ...ch,
      name,
      eyebrow: `${ch.num} · ${name}`,
      title: copy.title,
      serifAccent: copy.serifAccent,
      summary: copy.summary,
      highlights: copy.highlights,
    };
  });

  const currentMeta = chapters[activeChapter];

  const renderModuleWindow = (id: ModuleId, idx: number, isMobile = false) => {
    const headerAttr = isMobile ? {} : { "data-stage-header": idx };
    const cardsAttr = isMobile ? {} : { "data-stage-cards": idx };
    const floatAttr = isMobile ? {} : { "data-stage-float": idx };

    if (id === "documents") {
      return (
        <div className="relative w-full max-w-[560px]" style={{ transformStyle: "preserve-3d" }}>
          {/* App Window matching /documents (DocumentsClient.tsx) */}
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-fluent-16">
            {/* PageHeader + CommandBar */}
            <div {...headerAttr} className="space-y-3" style={{ transformStyle: "preserve-3d" }}>
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand">
                    <FileText className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-text-primary">{t(K.nav.documents)}</p>
                    <p className="text-xs text-text-muted">
                      {t(K.landing.tour.mock.documents.subtitle)}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs tabular-nums text-text-muted">
                  {t(K.landing.tour.mock.documents.fileCount, { count: 148 })}
                </span>
              </div>

              {/* CommandBar */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted/50 px-2.5 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-brand px-2.5 py-1.5 font-medium text-white">
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {t(K.shell.userMenu.uploadDocument)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 font-medium text-text-primary">
                  <Camera className="h-3.5 w-3.5 text-text-secondary" strokeWidth={1.5} />
                  {t(K.shell.userMenu.scanDocument)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-text-secondary">
                  <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {t(K.landing.tour.mock.documents.newFolder)}
                </span>
              </div>
            </div>

            {/* Toolbar Surface */}
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/30 px-3 py-2 text-xs text-text-muted">
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
                {t(K.landing.tour.mock.documents.filter)}
              </span>
              <div className="flex items-center gap-2 font-mono">
                <span className="rounded border border-border-subtle bg-surface px-2 py-0.5 text-text-secondary">
                  {t(K.landing.tour.mock.documents.allFolders)}
                </span>
                <span className="rounded border border-border-subtle bg-surface px-2 py-0.5 text-text-secondary">
                  PDF
                </span>
              </div>
            </div>

            {/* Document Cards Grid */}
            <div {...cardsAttr} className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                {
                  name: "Health_Policy_2027.pdf",
                  folder: t(K.landing.tour.mock.documents.folderInsurance, { pages: 3 }),
                  ai: t(K.landing.preview.documents.completed),
                  tone: "bg-success-subtle text-success",
                },
                {
                  name: "Passport_Renewal.pdf",
                  folder: t(K.landing.tour.mock.documents.folderIdentity, { pages: 2 }),
                  ai: t(K.landing.preview.documents.dateDetected),
                  tone: "bg-brand-subtle text-brand",
                },
                {
                  name: "Form_16_AY26.pdf",
                  folder: t(K.landing.tour.mock.documents.folderTax, { pages: 8 }),
                  ai: t(K.landing.preview.documents.completed),
                  tone: "bg-success-subtle text-success",
                },
                {
                  name: "Home_Deed_Scan.pdf",
                  folder: t(K.landing.tour.mock.documents.folderProperty, { pages: 12 }),
                  ai: t(K.landing.tour.mock.documents.ocrIndexed),
                  tone: "bg-surface-muted text-text-secondary",
                },
              ].map((doc) => (
                <div
                  key={doc.name}
                  className="rounded-xl border border-border-subtle bg-surface-elevated p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-brand" strokeWidth={1.5} />
                    <span className={cn("rounded px-2 py-0.5 font-mono text-[11px]", doc.tone)}>
                      {doc.ai}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-xs font-medium text-text-primary">{doc.name}</p>
                  <p className="mt-0.5 text-xs text-text-muted">{doc.folder}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 3D Floating Layer: Camera Perspective Crop + Drive Mirror */}
          <div
            {...floatAttr}
            className="vaulty-layer-front mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated p-3 shadow-fluent-16 sm:absolute sm:-bottom-5 sm:-right-4 sm:mt-0 sm:w-72"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand">
                <ScanText className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <p className="text-xs font-medium text-text-primary">
                  {t(K.landing.tour.mock.documents.scanSyncTitle)}
                </p>
                <p className="font-mono text-[11px] text-text-muted">
                  {t(K.landing.tour.mock.documents.renewalMeta)}
                </p>
              </div>
            </div>
            <Cloud className="h-4 w-4 shrink-0 text-success" strokeWidth={1.5} />
          </div>
        </div>
      );
    }

    if (id === "wealth") {
      const isInr = wealthCurrency === "INR";
      return (
        <div className="relative w-full max-w-[560px]" style={{ transformStyle: "preserve-3d" }}>
          {/* App Window matching /wealth (WealthClient.tsx) */}
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-fluent-16">
            <div {...headerAttr} className="space-y-3" style={{ transformStyle: "preserve-3d" }}>
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-emerald-600 dark:text-emerald-400">
                    <Wallet className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      {t(K.landing.tour.mock.wealth.title)}
                    </p>
                    <p className="text-xs text-text-muted">
                      {t(K.landing.tour.mock.wealth.subtitle)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 rounded-md border border-border-subtle bg-surface-muted p-0.5 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() => setWealthCurrency("INR")}
                    className={cn(
                      "rounded px-2 py-0.5 transition-colors",
                      isInr
                        ? "bg-brand font-medium text-white"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    INR (6)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWealthCurrency("EUR")}
                    className={cn(
                      "rounded px-2 py-0.5 transition-colors",
                      !isInr
                        ? "bg-brand font-medium text-white"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    EUR (2)
                  </button>
                </div>
              </div>

              {/* CommandBar matching WealthClient */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted/50 px-2.5 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-brand px-2.5 py-1.5 font-medium text-white">
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {t(K.landing.tour.mock.wealth.addAccount)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 font-medium text-text-primary">
                  <Gem className="h-3.5 w-3.5 text-text-secondary" strokeWidth={1.5} />
                  {t(K.landing.tour.mock.wealth.addAsset)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-text-secondary">
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {t(K.nav.importStatement)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-text-secondary">
                  <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {t(K.landing.tour.mock.wealth.connectBrokers)}
                </span>
              </div>
            </div>

            {/* WealthSummaryCard */}
            <div {...cardsAttr} className="mt-3 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
                <p className="text-xs text-text-muted">
                  {t(K.landing.tour.mock.wealth.totalAssets)}
                </p>
                <p className="mt-1 font-mono text-base font-medium tabular-nums text-text-primary">
                  {isInr ? "₹45,65,400" : "€54,200"}
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
                <p className="text-xs text-text-muted">
                  {t(K.landing.tour.mock.wealth.liabilities)}
                </p>
                <p className="mt-1 font-mono text-base font-medium tabular-nums text-danger">
                  {isInr ? "₹2,80,000" : "€1,850"}
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
                <p className="text-xs text-text-muted">{t(K.landing.tour.mock.wealth.netWorth)}</p>
                <p className="mt-1 font-mono text-base font-medium tabular-nums text-success">
                  {isInr ? "₹42,85,400" : "€52,350"}
                </p>
              </div>
            </div>

            {/* Portfolio breakdown bar + Active accounts */}
            <div className="mt-3 rounded-xl border border-border-subtle bg-surface-elevated p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-text-primary">
                  {t(K.landing.tour.mock.wealth.yourAccounts)}
                </span>
                <span className="font-mono text-text-muted">
                  {t(K.landing.tour.mock.wealth.activeOnly)}
                </span>
              </div>
              <div className="mt-2.5 divide-y divide-border-subtle text-xs">
                <div className="flex items-center justify-between py-2">
                  <span className="text-text-primary">
                    {isInr ? "HDFC Savings Account" : "N26 Checking Account"}
                  </span>
                  <span className="font-mono font-medium tabular-nums text-text-primary">
                    {isInr ? "₹14,20,000" : "€18,400"}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-text-primary">
                    {isInr ? "Index Mutual Funds" : "MSCI World ETF"}
                  </span>
                  <span className="font-mono font-medium tabular-nums text-success">
                    {isInr ? "₹31,45,400" : "€35,800"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3D Floating Layer: Zerodha & Upstox + Physical Assets Separation */}
          <div
            {...floatAttr}
            className="vaulty-layer-front mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated p-3 shadow-fluent-16 sm:absolute sm:-bottom-5 sm:-right-4 sm:mt-0 sm:w-72"
          >
            <div>
              <p className="text-xs font-medium text-text-primary">
                {t(K.landing.tour.mock.wealth.brokersSynced)}
              </p>
              <p className="font-mono text-[11px] text-success">+₹3,18,240 (+14.8% overall)</p>
            </div>
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" strokeWidth={1.5} />
          </div>
        </div>
      );
    }

    if (id === "credentials") {
      const pageTitle =
        credTab === "authenticator"
          ? t(K.landing.tour.mock.credentials.titleAuthenticator)
          : credTab === "bank"
            ? t(K.landing.tour.mock.credentials.titleBank)
            : t(K.landing.tour.mock.credentials.titleApp);
      return (
        <div className="relative w-full max-w-[560px]" style={{ transformStyle: "preserve-3d" }}>
          {/* App Window matching /credentials (PasswordsClient.tsx) */}
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-fluent-16">
            <div {...headerAttr} className="space-y-3" style={{ transformStyle: "preserve-3d" }}>
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand">
                    <Lock className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      Credentials · {pageTitle}
                    </p>
                    <p className="text-xs text-text-muted">
                      {t(K.landing.tour.mock.credentials.subtitle)}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-[11px] text-success">
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {t(K.landing.tour.mock.credentials.unlocked)}
                </span>
              </div>

              {/* CommandBar matching PasswordsClient */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/50 px-2.5 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-brand px-2.5 py-1.5 font-medium text-white">
                    {credTab === "authenticator" ? (
                      <>
                        <Camera className="h-3.5 w-3.5" strokeWidth={1.5} />
                        {t(K.landing.tour.mock.credentials.scanQr)}
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                        {credTab === "bank"
                          ? t(K.landing.tour.mock.credentials.addBankCredential)
                          : t(K.landing.tour.mock.credentials.addAppCredential)}
                      </>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-text-secondary">
                    <Key className="h-3.5 w-3.5 text-success" strokeWidth={1.5} />
                    {t(K.landing.tour.mock.credentials.recoveryActive)}
                  </span>
                </div>
              </div>
            </div>

            {/* Interactive Tabs matching PasswordsClient */}
            <div className="mt-3 flex items-center gap-1 border-b border-border-subtle text-xs">
              {(
                [
                  {
                    key: "account",
                    labelKey: K.landing.tour.mock.credentials.tabAppPass,
                    count: 24,
                  },
                  {
                    key: "bank",
                    labelKey: K.landing.tour.mock.credentials.tabBankPass,
                    count: 8,
                  },
                  {
                    key: "authenticator",
                    labelKey: K.landing.tour.mock.credentials.tabAuthenticator,
                    count: 6,
                  },
                ] as const
              ).map((tab) => {
                const active = credTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCredTab(tab.key)}
                    className={cn(
                      "relative flex items-center gap-1.5 px-3 py-2 font-medium transition-colors",
                      active
                        ? "text-text-primary after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:bg-brand"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    <span>{t(tab.labelKey)}</span>
                    <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-text-muted">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div {...cardsAttr} className="mt-3 space-y-2.5">
              {credTab === "account" && (
                <>
                  <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-elevated p-3">
                    <div>
                      <p className="text-xs font-medium text-text-primary">Cloud Console</p>
                      <p className="text-xs text-text-muted">admin@household.org</p>
                      <p className="mt-1 font-mono text-xs text-brand">
                        {revealSecret ? "vlt_9K!mP2#xQ" : "••••••••••••"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRevealSecret((v) => !v)}
                      aria-label={
                        revealSecret
                          ? t(K.landing.tour.mock.credentials.hidePassword)
                          : t(K.landing.tour.mock.credentials.revealPassword)
                      }
                      className="rounded-lg border border-border-subtle bg-surface p-2 text-text-secondary hover:text-text-primary"
                    >
                      {revealSecret ? (
                        <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-elevated p-3">
                    <div>
                      <p className="text-xs font-medium text-text-primary">Income Tax Portal</p>
                      <p className="text-xs text-text-muted">PAN •••••4821F</p>
                    </div>
                    <span className="font-mono text-xs text-text-muted">AES-256-GCM</span>
                  </div>
                </>
              )}

              {credTab === "bank" && (
                <>
                  <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-text-primary">HDFC Netbanking</p>
                      <span className="font-mono text-xs text-text-muted">Cust ID ••••8821</span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-xs">
                      <div className="rounded border border-border-subtle bg-surface px-2 py-1.5 text-text-secondary">
                        ATM ••••
                      </div>
                      <div className="rounded border border-border-subtle bg-surface px-2 py-1.5 text-text-secondary">
                        UPI ••••••
                      </div>
                      <div className="rounded border border-border-subtle bg-surface px-2 py-1.5 text-text-secondary">
                        Txn ••••
                      </div>
                    </div>
                  </div>
                </>
              )}

              {credTab === "authenticator" && (
                <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-elevated p-3.5">
                  <div>
                    <p className="text-xs font-medium text-text-primary">GitHub · Primary</p>
                    <p className="mt-1 font-mono text-xl font-medium tracking-[0.12em] tabular-nums text-text-primary">
                      {totpTick > 15 ? "482 910" : "731 049"}
                    </p>
                    <p className="text-xs text-text-muted">
                      {t(K.landing.tour.mock.credentials.qrReady)}
                    </p>
                  </div>
                  <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                    <svg className="h-12 w-12 -rotate-90" viewBox="0 0 36 36">
                      <circle
                        cx="18"
                        cy="18"
                        r="15.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        className="text-border-subtle"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="15.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray="100, 100"
                        strokeDashoffset={100 - (totpTick / 30) * 100}
                        className={cn(
                          "transition-[stroke-dashoffset] duration-700",
                          totpTick <= 5 ? "text-danger" : "text-brand",
                        )}
                      />
                    </svg>
                    <span className="absolute font-mono text-xs font-medium tabular-nums text-text-primary">
                      {totpTick}s
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3D Floating Layer: App Lock & PBKDF2 Key Memory */}
          <div
            {...floatAttr}
            className="vaulty-layer-front mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated p-3 shadow-fluent-16 sm:absolute sm:-bottom-5 sm:-right-4 sm:mt-0 sm:w-72"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand">
                <KeyRound className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <p className="text-xs font-medium text-text-primary">
                  {t(K.landing.tour.mock.credentials.appLockTitle)}
                </p>
                <p className="font-mono text-[11px] text-text-muted">
                  {t(K.landing.tour.mock.credentials.appLockMeta)}
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (id === "reminders") {
      return (
        <div className="relative w-full max-w-[560px]" style={{ transformStyle: "preserve-3d" }}>
          {/* App Window matching /reminders (RemindersClient.tsx) */}
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-fluent-16">
            <div {...headerAttr} className="space-y-3" style={{ transformStyle: "preserve-3d" }}>
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-amber-600 dark:text-amber-400">
                    <BellRing className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-text-primary">{t(K.nav.reminders)}</p>
                    <p className="text-xs text-text-muted">
                      {t(K.landing.tour.mock.reminders.subtitle)}
                    </p>
                  </div>
                </div>
              </div>

              {/* CommandBar with List / Calendar farItems */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/50 px-2.5 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-brand px-2.5 py-1.5 font-medium text-white">
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {t(K.landing.tour.mock.reminders.addReminder)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setReminderView("list")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors",
                      reminderView === "list"
                        ? "bg-surface text-brand shadow-fluent-2"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    <List className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {t(K.landing.tour.mock.reminders.list)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReminderView("calendar")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors",
                      reminderView === "calendar"
                        ? "bg-surface text-brand shadow-fluent-2"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    <Calendar className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {t(K.landing.tour.mock.reminders.calendar)}
                  </button>
                </div>
              </div>
            </div>

            {/* 3 StatCards matching RemindersClient */}
            <div {...cardsAttr} className="mt-3 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
                <p className="text-xs text-text-muted">
                  {t(K.landing.tour.mock.reminders.activeReminders)}
                </p>
                <p className="mt-1 font-mono text-lg font-medium tabular-nums text-text-primary">
                  6
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
                <p className="text-xs text-text-muted">
                  {t(K.landing.tour.mock.reminders.dueIn7Days)}
                </p>
                <p className="mt-1 font-mono text-lg font-medium tabular-nums text-warning">2</p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
                <p className="text-xs text-text-muted">
                  {t(K.landing.tour.mock.reminders.emailAlerts)}
                </p>
                <p className="mt-1 font-mono text-lg font-medium tabular-nums text-success">5</p>
              </div>
            </div>

            {reminderView === "list" ? (
              <div className="mt-3 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-elevated text-xs">
                {[
                  {
                    icon: CreditCard,
                    title: t(K.landing.tour.mock.reminders.item1Title),
                    cat: t(K.landing.tour.mock.reminders.item1Cat),
                    due: t(K.landing.preview.reminders.dueTomorrow),
                    tone: "text-warning",
                  },
                  {
                    icon: ShieldCheck,
                    title: t(K.landing.tour.mock.reminders.item2Title),
                    cat: t(K.landing.tour.mock.reminders.item2Cat),
                    due: t(K.landing.tour.mock.reminders.item2Due),
                    tone: "text-text-secondary",
                  },
                  {
                    icon: FileText,
                    title: t(K.landing.tour.mock.reminders.item3Title),
                    cat: t(K.landing.tour.mock.reminders.item3Cat),
                    due: t(K.landing.tour.mock.reminders.item3Due),
                    tone: "text-text-muted",
                  },
                ].map((r) => {
                  const RIcon = r.icon;
                  return (
                    <div key={r.title} className="flex items-center justify-between px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <RIcon className="h-4 w-4 shrink-0 text-text-secondary" strokeWidth={1.5} />
                        <div>
                          <p className="font-medium text-text-primary">{r.title}</p>
                          <p className="text-text-muted">{r.cat}</p>
                        </div>
                      </div>
                      <span className={cn("font-mono tabular-nums", r.tone)}>{r.due}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-border-subtle bg-surface-elevated p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-medium text-text-primary">
                  <span>December 2026</span>
                  <span className="font-mono text-text-muted">
                    {t(K.landing.tour.mock.reminders.scheduled, { count: 3 })}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center font-mono text-[11px] tabular-nums">
                  {t(K.landing.tour.mock.reminders.weekdays)
                    .split(",")
                    .map((d, i) => (
                      <span key={`${d}-${i}`} className="py-1 text-text-muted">
                        {d}
                      </span>
                    ))}
                  {Array.from({ length: 14 }, (_, i) => {
                    const day = i + 1;
                    const highlight = day === 3 || day === 14;
                    return (
                      <span
                        key={day}
                        className={cn(
                          "rounded py-1",
                          highlight
                            ? "bg-brand-subtle font-medium text-brand"
                            : "text-text-secondary",
                        )}
                      >
                        {day}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3D Floating Layer: Multi-channel alert dispatch */}
          <div
            {...floatAttr}
            className="vaulty-layer-front mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated p-3 shadow-fluent-16 sm:absolute sm:-bottom-5 sm:-right-4 sm:mt-0 sm:w-72"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-warning">
                <Bell className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <p className="text-xs font-medium text-text-primary">
                  {t(K.landing.tour.mock.reminders.channelsTitle)}
                </p>
                <p className="font-mono text-[11px] text-text-muted">
                  {t(K.landing.tour.mock.reminders.leadAlerts)}
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 05: Notes matching /notes (NotesClient.tsx)
    return (
      <div className="relative w-full max-w-[560px]" style={{ transformStyle: "preserve-3d" }}>
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-fluent-16">
          <div {...headerAttr} className="space-y-3" style={{ transformStyle: "preserve-3d" }}>
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-teal-600 dark:text-teal-400">
                  <StickyNote className="h-4 w-4" strokeWidth={1.5} />
                </span>
                <div>
                  <p className="text-sm font-medium text-text-primary">{t(K.nav.notes)}</p>
                  <p className="text-xs text-text-muted">{t(K.landing.tour.mock.notes.subtitle)}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-xs text-success">
                <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                {t(K.landing.tour.mock.notes.saved)}
              </span>
            </div>

            {/* CommandBar matching NotesClient */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/50 px-2.5 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-brand px-2.5 py-1.5 font-medium text-white">
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                {t(K.landing.tour.mock.notes.newPage)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-text-secondary">
                <Users className="h-3.5 w-3.5" strokeWidth={1.5} />
                {t(K.landing.tour.mock.notes.familyNotes)}
              </span>
            </div>
          </div>

          {/* Two-Pane Split Layout matching NotesClient */}
          <div {...cardsAttr} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[0.42fr_0.58fr]">
            {/* Left Page Index */}
            <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-elevated text-xs">
              <div className="flex items-center gap-2 px-3 py-2 text-text-muted">
                <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>{t(K.landing.tour.mock.notes.searchPages)}</span>
              </div>
              <div className="border-l-4 border-l-brand bg-brand/10 px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="truncate font-medium text-brand">
                    {t(K.landing.preview.notes.title)}
                  </span>
                  <Pin className="h-3 w-3 shrink-0 text-amber-500" strokeWidth={1.5} />
                </div>
                <span className="text-[11px] text-text-muted">Dec 2</span>
              </div>
              <div className="border-l-4 border-l-teal-500 px-3 py-2.5">
                <p className="truncate font-medium text-text-primary">
                  {t(K.landing.tour.mock.notes.pageHomeInventory)}
                </p>
                <span className="text-[11px] text-text-muted">Nov 28</span>
              </div>
              <div className="px-3 py-2.5">
                <p className="truncate font-medium text-text-primary">
                  {t(K.landing.tour.mock.notes.pageEmergencyContacts)}
                </p>
                <span className="text-[11px] text-text-muted">Nov 14</span>
              </div>
            </div>

            {/* Right Editorial Canvas */}
            <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
              <div className="flex items-center justify-between border-b border-border-subtle pb-2">
                <p className="text-xs font-medium text-text-primary">
                  {t(K.landing.preview.notes.title)}
                </p>
                <div className="flex gap-1 rounded border border-border-subtle bg-surface-muted p-0.5 text-[11px]">
                  {(
                    [
                      { m: "rich", labelKey: K.landing.tour.mock.notes.modeRich },
                      { m: "markdown", labelKey: K.landing.tour.mock.notes.modeMarkdown },
                      { m: "preview", labelKey: K.landing.tour.mock.notes.modePreview },
                    ] as const
                  ).map(({ m, labelKey }) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setNoteMode(m)}
                      className={cn(
                        "rounded px-1.5 py-0.5 capitalize transition-colors",
                        noteMode === m
                          ? "bg-surface font-medium text-text-primary"
                          : "text-text-muted",
                      )}
                    >
                      {t(labelKey)}
                    </button>
                  ))}
                </div>
              </div>

              {noteMode === "markdown" ? (
                <pre className="mt-2.5 overflow-x-auto rounded-lg border border-border-subtle bg-surface p-2.5 font-mono text-[11px] leading-relaxed text-text-secondary">
                  {`## FY 2026 Filing\n- [${checklist[0] ? "x" : " "}] Upload Form 16\n- [${checklist[1] ? "x" : " "}] Verify policy receipt\n- [${checklist[2] ? "x" : " "}] Share folder`}
                </pre>
              ) : (
                <div className="mt-2.5 space-y-2 text-xs">
                  {[
                    t(K.landing.tour.mock.notes.check1),
                    t(K.landing.tour.mock.notes.check2),
                    t(K.landing.tour.mock.notes.check3),
                  ].map((label, cIdx) => {
                    const checked = checklist[cIdx];
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() =>
                          setChecklist((prev) => prev.map((v, i) => (i === cIdx ? !v : v)))
                        }
                        className="flex w-full items-center gap-2 text-left text-text-primary"
                      >
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                            checked
                              ? "border-success bg-success-subtle text-success"
                              : "border-border bg-surface",
                          )}
                        >
                          {checked && <Check className="h-2.5 w-2.5" strokeWidth={2} />}
                        </span>
                        <span className={cn(checked && "text-text-muted line-through")}>
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3D Floating Layer: Family Read-Only Note Access */}
        <div
          {...floatAttr}
          className="vaulty-layer-front mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated p-3 shadow-fluent-16 sm:absolute sm:-bottom-5 sm:-right-4 sm:mt-0 sm:w-72"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-teal-600 dark:text-teal-400">
              <Mail className="h-4 w-4" strokeWidth={1.5} />
            </span>
            <div>
              <p className="text-xs font-medium text-text-primary">
                {t(K.landing.tour.mock.notes.pairedTitle)}
              </p>
              <p className="font-mono text-[11px] text-text-muted">
                {t(K.landing.tour.mock.notes.pairedMeta)}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      id="ecosystem"
      ref={trackRef}
      aria-label={t(K.landing.tour.ariaLabel)}
      className="relative scroll-mt-20 border-b border-border-subtle lg:h-[520vh]"
    >
      {/* Desktop Sticky 3D Scrollytelling Viewport */}
      <div
        ref={stageContainerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={cn(
          "relative overflow-hidden py-16 lg:sticky lg:top-16 lg:flex lg:h-[calc(100vh-4rem)] lg:items-center lg:py-0",
          motionPaused && "vaulty-motion-paused",
        )}
      >
        {/* Desktop Scrollytelling Split */}
        <div className="relative z-10 mx-auto hidden w-full max-w-6xl px-6 lg:grid lg:grid-cols-[0.84fr_1.16fr] lg:items-center lg:gap-12">
          {/* Left Column: Active Module Narrative & 5-Module Stepper */}
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs text-text-muted tabular-nums">
                {t(K.landing.tour.scrollHint, { num: currentMeta.num })}
              </span>

              <button
                type="button"
                onClick={toggleMotion}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary"
              >
                {motionPaused ? (
                  <>
                    <Play className="h-3.5 w-3.5 text-brand" strokeWidth={1.5} />
                    {t(K.landing.tour.resumeMotion)}
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5 text-text-muted" strokeWidth={1.5} />
                    {t(K.landing.tour.pauseMotion)}
                  </>
                )}
              </button>
            </div>

            {/* Active Chapter Narrative */}
            <div className="rounded-2xl border border-border bg-surface p-6 shadow-fluent-8">
              <p className={cn("font-mono text-xs font-medium", currentMeta.accentClass)}>
                {currentMeta.eyebrow}
              </p>
              <h2 className="mt-2 text-[2rem] font-medium leading-[1.12] tracking-[-0.02em] text-text-primary">
                {currentMeta.title}{" "}
                <span className={cn("font-editorial font-normal", currentMeta.accentClass)}>
                  {currentMeta.serifAccent}
                </span>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-text-secondary">
                {currentMeta.summary}
              </p>
              <ul className="mt-5 space-y-2 border-t border-border-subtle pt-4">
                {currentMeta.highlights.map((item) => (
                  <li key={item} className="flex items-center gap-2.5 text-xs text-text-primary">
                    <Check className="h-3.5 w-3.5 shrink-0 text-success" strokeWidth={1.5} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 5-Module Navigation Rail matching exact Sidebar module names */}
            <div
              className="grid grid-cols-5 gap-2"
              role="tablist"
              aria-label={t(K.landing.tour.modulesAria)}
            >
              {chapters.map((ch, idx) => {
                const active = idx === activeChapter;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => jumpToChapter(idx)}
                    className={cn(
                      "rounded-lg border px-2.5 py-2 text-left transition-colors",
                      active
                        ? "border-brand bg-surface-elevated"
                        : "border-border-subtle bg-surface/80 hover:border-border hover:bg-surface",
                    )}
                  >
                    <span
                      className={cn(
                        "block font-mono text-[11px] tabular-nums",
                        active ? ch.accentClass : "text-text-muted",
                      )}
                    >
                      {ch.num}
                    </span>
                    <span className="mt-0.5 block truncate text-xs font-medium text-text-primary">
                      {ch.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: 5 Distinct Module Windows Orbiting in 3D Space */}
          <div className="space-y-3">
            <div className="vaulty-3d-scene relative flex h-[480px] items-center justify-center">
              {chapters.map((ch, idx) => {
                const isActive = idx === activeChapter;
                return (
                  <div
                    key={ch.id}
                    data-stage-scene={idx}
                    style={{ transformStyle: "preserve-3d" }}
                    className={cn(
                      "absolute inset-0 flex items-center justify-center will-change-transform",
                      isActive
                        ? "visible z-20 opacity-100 pointer-events-auto"
                        : "invisible z-0 opacity-0 pointer-events-none",
                    )}
                  >
                    {renderModuleWindow(ch.id, idx, false)}
                  </div>
                );
              })}
            </div>

            {/* Active position indicator across the 5 modules */}
            <div className="mx-auto flex w-full max-w-[560px] items-center justify-between gap-4 px-1">
              <span className="font-mono text-xs tabular-nums text-text-muted">
                {t(K.landing.tour.modulePosition, { num: currentMeta.num })} ·{" "}
                <span className="font-medium text-text-primary">{currentMeta.name}</span>
              </span>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {chapters.map((ch, idx) => (
                  <span
                    key={ch.id}
                    className={cn(
                      "h-1.5 rounded-full transition-[width,background-color] duration-200",
                      idx === activeChapter ? "w-6 bg-brand" : "w-1.5 bg-border",
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile & Reduced-Motion Clean Vertical 5-Module Stack */}
        <div className="relative z-10 mx-auto w-full max-w-6xl space-y-8 px-4 sm:px-6 lg:hidden">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium text-text-muted">{t(K.landing.tour.yourSpace)}</p>
              <h2 className="mt-1 text-2xl font-medium tracking-[-0.02em] text-text-primary sm:text-3xl">
                {t(K.landing.tour.mobileTitleA)}{" "}
                <span className="font-editorial font-normal text-brand">
                  {t(K.landing.tour.mobileTitleB)}
                </span>
              </h2>
            </div>
            <button
              type="button"
              onClick={toggleMotion}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary"
            >
              {motionPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-brand" strokeWidth={1.5} />
                  {t(K.landing.tour.resumeMotion)}
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-text-muted" strokeWidth={1.5} />
                  {t(K.landing.tour.pauseMotion)}
                </>
              )}
            </button>
          </div>

          <div className="space-y-8">
            {chapters.map((ch, idx) => (
              <div
                key={ch.id}
                id={`vaulty-mobile-chapter-${idx}`}
                className="vaulty-scroll-card space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-fluent-4"
              >
                <div>
                  <p className={cn("font-mono text-xs font-medium", ch.accentClass)}>
                    {ch.eyebrow}
                  </p>
                  <h3 className="mt-1.5 text-xl font-medium leading-tight text-text-primary">
                    {ch.title}{" "}
                    <span className={cn("font-editorial font-normal", ch.accentClass)}>
                      {ch.serifAccent}
                    </span>
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-text-secondary">{ch.summary}</p>
                </div>
                <div className="vaulty-3d-scene">{renderModuleWindow(ch.id, idx, true)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
