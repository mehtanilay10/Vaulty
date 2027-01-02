"use client";

import {
  ArrowRightLeft,
  Gem,
  KeyRound,
  Mail,
  PieChart,
  Plus,
  TrendingUp,
  Upload,
  Wallet,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { WealthBreakdownChart } from "@/components/my-vault/wealth/WealthBreakdownChart";
import { WealthInsights } from "@/components/my-vault/wealth/WealthInsights";
import { WealthSubNav } from "@/components/my-vault/wealth/WealthSubNav";
import { WealthSummaryCard } from "@/components/my-vault/wealth/WealthSummaryCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { Blade } from "@/components/ui/Blade";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { K, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import type { WealthAccountDTO } from "@/types";
const AccountFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AccountFormModal").then((mod) => mod.AccountFormModal),
  { ssr: false },
);
const AssetFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AssetFormModal").then((mod) => mod.AssetFormModal),
  { ssr: false },
);
const StatementImportClient = dynamic(
  () =>
    import("@/app/(app)/my-vault/wealth/statements/import/StatementImportClient").then(
      (mod) => mod.StatementImportClient,
    ),
  { ssr: false },
);
const BrokerIntegrationBlade = dynamic(
  () =>
    import("@/components/my-vault/wealth/BrokerIntegrationBlade").then(
      (mod) => mod.BrokerIntegrationBlade,
    ),
  { ssr: false },
);
const PdfPasswordSettings = dynamic(
  () => import("@/components/settings/PdfPasswordSettings").then((mod) => mod.PdfPasswordSettings),
  { ssr: false },
);

export interface WealthClientProps {
  summary: {
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
    accountCount: number;
    totalPhysicalAssets?: number;
    physicalAssetCount?: number;
    currency?: string | null;
    currencyTotals: Array<{
      currency: string;
      totalAssets: number;
      totalLiabilities: number;
      netWorth: number;
      accountCount: number;
      totalPhysicalAssets?: number;
      physicalAssetCount?: number;
      byType: Array<{ type: string; amount: number; percentage: number }>;
      liabilityByType: Array<{ type: string; amount: number; percentage: number }>;
      physicalAssetByType?: Array<{ type: string; amount: number; percentage: number }>;
      byCategory: Array<{ category: string; amount: number; percentage: number }>;
    }>;
  };
  breakdown: {
    byType: Array<{ type: string; amount: number; percentage: number }>;
    liabilityByType: Array<{ type: string; amount: number; percentage: number }>;
    physicalAssetByType?: Array<{ type: string; amount: number; percentage: number }>;
    byCategory: Array<{ category: string; amount: number; percentage: number }>;
  };
  accounts: WealthAccountDTO[];
}

export function WealthClient({ summary, breakdown, accounts }: WealthClientProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isAddAssetOpen, setIsAddAssetOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isPdfPasswordsOpen, setIsPdfPasswordsOpen] = useState(false);
  const [isBrokersOpen, setIsBrokersOpen] = useState(false);

  // Filter out USD as requested ("on wealth usd should not be visible")
  const visibleTotals = (summary.currencyTotals || []).filter((t) => t.currency !== "USD");
  const defaultCurrency =
    visibleTotals.find((t) => t.currency === "INR")?.currency ||
    visibleTotals[0]?.currency ||
    summary.currency ||
    "INR";

  const [selectedCurrency, setSelectedCurrency] = useState<string>(defaultCurrency);

  const activeTotal =
    visibleTotals.find((t) => t.currency === selectedCurrency) ||
    visibleTotals[0] ||
    summary.currencyTotals?.[0];

  const totalAssets = activeTotal?.totalAssets ?? summary.totalAssets;
  const totalLiabilities = activeTotal?.totalLiabilities ?? summary.totalLiabilities;
  const netWorth = activeTotal?.netWorth ?? summary.netWorth;
  const accountCount = activeTotal?.accountCount ?? summary.accountCount;
  const totalPhysicalAssets = activeTotal?.totalPhysicalAssets ?? summary.totalPhysicalAssets ?? 0;
  const physicalAssetCount = activeTotal?.physicalAssetCount ?? summary.physicalAssetCount ?? 0;
  const assetBreakdown = activeTotal?.byType?.length ? activeTotal.byType : breakdown.byType;
  const liabilityBreakdown = activeTotal?.liabilityByType?.length
    ? activeTotal.liabilityByType
    : breakdown.liabilityByType;
  const currentCurrency = activeTotal?.currency || selectedCurrency;

  const openAddAccount = () => setIsAddOpen(true);
  const openAddAsset = () => setIsAddAssetOpen(true);
  const handleSaved = () => router.refresh();

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader title={t(K.wealth.overviewTitle)} icon={<Wallet className="h-5 w-5" />} />
        <WealthSubNav />

        <CommandBar
          farItems={
            visibleTotals.length > 1 ? (
              <div className="flex items-center gap-1 rounded-md border border-border-subtle bg-surface-muted/60 p-0.5">
                {visibleTotals.map((tot) => (
                  <button
                    key={tot.currency}
                    type="button"
                    onClick={() => setSelectedCurrency(tot.currency)}
                    className={cn(
                      "rounded px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors",
                      selectedCurrency === tot.currency
                        ? "bg-brand font-semibold text-white shadow-2xs"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    {tot.currency}
                    <span className="ml-1 text-[10px] opacity-75">({tot.accountCount})</span>
                  </button>
                ))}
              </div>
            ) : undefined
          }
        >
          <CommandBarButton
            primary
            icon={<Plus className="h-3.5 w-3.5 text-white" />}
            onClick={openAddAccount}
          >
            {t(K.wealth.addAccount)}
          </CommandBarButton>
          <CommandBarButton icon={<Gem className="h-3.5 w-3.5" />} onClick={openAddAsset}>
            {t(K.wealth.addAsset)}
          </CommandBarButton>
          <CommandBarButton
            icon={<Upload className="h-3.5 w-3.5" />}
            onClick={() => setIsImportOpen(true)}
          >
            {t(K.nav.importStatement)}
          </CommandBarButton>
          <CommandBarButton
            icon={<KeyRound className="h-3.5 w-3.5" />}
            onClick={() => setIsPdfPasswordsOpen(true)}
          >
            {t(K.settings.sections.pdfPasswords)}
          </CommandBarButton>
          <CommandBarButton
            icon={<TrendingUp className="h-3.5 w-3.5" />}
            onClick={() => setIsBrokersOpen(true)}
          >
            {t(K.wealth.connectBrokers)}
          </CommandBarButton>
          <CommandBarDivider />
          <CommandBarButton
            icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
            item={{
              key: "transactions",
              label: t(K.nav.transactions),
              href: "/my-vault/wealth/transactions",
            }}
          />
          <CommandBarButton
            icon={<Mail className="h-3.5 w-3.5" />}
            item={{
              key: "email-sync",
              label: t(K.wealth.syncEmail),
              href: "/connections/email-sync",
            }}
          />
        </CommandBar>
      </div>

      {/* 1. Asymmetric Balance Sheet Hero */}
      <WealthSummaryCard
        totalAssets={totalAssets}
        totalLiabilities={totalLiabilities}
        netWorth={netWorth}
        accountCount={accountCount}
        currency={currentCurrency}
        totalPhysicalAssets={totalPhysicalAssets}
        physicalAssetCount={physicalAssetCount}
      />

      {/* 2. Portfolio Allocation & Tabbed Analytics */}
      <section className="space-y-3">
        <SectionHeader
          icon={<PieChart className="h-4 w-4" />}
          title={t(K.wealth.portfolioTitle)}
          description={t(K.wealth.portfolioDesc)}
        />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7">
            <WealthBreakdownChart
              title={t(K.wealth.accountsAllocation)}
              items={assetBreakdown}
              currency={currentCurrency}
              emptyMessage={t(K.wealth.emptyAssetBreakdown)}
              className={liabilityBreakdown.length === 0 ? "h-full" : undefined}
            />
            {liabilityBreakdown.length > 0 && (
              <WealthBreakdownChart
                title={t(K.wealth.liabilitiesTitle)}
                tone="liability"
                compact
                items={liabilityBreakdown}
                currency={currentCurrency}
                emptyMessage={t(K.wealth.emptyLiabilityBreakdown)}
              />
            )}
          </div>
          <div className="xl:col-span-5">
            <WealthInsights currency={currentCurrency} variant="tabbed" />
          </div>
        </div>
      </section>

      {isAddOpen && (
        <AccountFormModal
          isOpen={isAddOpen}
          onClose={() => setIsAddOpen(false)}
          onSaved={handleSaved}
        />
      )}

      {isAddAssetOpen && (
        <AssetFormModal
          isOpen={isAddAssetOpen}
          onClose={() => setIsAddAssetOpen(false)}
          onSaved={handleSaved}
        />
      )}

      {isImportOpen && (
        <Blade
          open={isImportOpen}
          onClose={() => setIsImportOpen(false)}
          title={t(K.wealth.importStatementTitle)}
          size="xl"
        >
          <StatementImportClient accounts={accounts} />
        </Blade>
      )}

      {isPdfPasswordsOpen && (
        <Blade
          open={isPdfPasswordsOpen}
          onClose={() => setIsPdfPasswordsOpen(false)}
          title={t(K.settings.security.pdfTitle)}
          description={t(K.settings.security.pdfDesc)}
          size="xl"
        >
          <PdfPasswordSettings />
        </Blade>
      )}

      {isBrokersOpen && (
        <BrokerIntegrationBlade
          open={isBrokersOpen}
          onClose={() => setIsBrokersOpen(false)}
          onChanged={handleSaved}
        />
      )}
    </div>
  );
}
