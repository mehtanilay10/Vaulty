"use client";

import { AlertTriangle, ArrowLeft, CheckCircle2, TrendingUp } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

import {
  BrokerIntegrationPanel,
  type InvestmentAccountOption,
} from "@/components/my-vault/wealth/BrokerIntegrationPanel";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { CommandBar, CommandBarButton } from "@/components/ui/CommandBar";
import { K, useTranslation } from "@/i18n";
import type { BrokerConnectionDTO } from "@/types";

interface BrokersClientProps {
  initialConnections: BrokerConnectionDTO[];
  initialInvestmentAccounts: InvestmentAccountOption[];
}

type BrokerErrorCode =
  | "zerodha_access_denied"
  | "zerodha_invalid_callback"
  | "zerodha_missing_credentials"
  | "zerodha_connection_failed"
  | "zerodha_connect_failed"
  | "upstox_access_denied"
  | "upstox_invalid_callback"
  | "upstox_missing_credentials"
  | "upstox_connection_failed"
  | "upstox_connect_failed";

const KNOWN_BROKER_ERRORS = new Set<BrokerErrorCode>([
  "zerodha_access_denied",
  "zerodha_invalid_callback",
  "zerodha_missing_credentials",
  "zerodha_connection_failed",
  "zerodha_connect_failed",
  "upstox_access_denied",
  "upstox_invalid_callback",
  "upstox_missing_credentials",
  "upstox_connection_failed",
  "upstox_connect_failed",
]);

function isBrokerError(code: string | null): code is BrokerErrorCode {
  return code !== null && KNOWN_BROKER_ERRORS.has(code as BrokerErrorCode);
}

export function BrokersClient({
  initialConnections,
  initialInvestmentAccounts,
}: BrokersClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useTranslation();

  const zerodhaConnected = searchParams.get("zerodha_connected") === "true";
  const upstoxConnected = searchParams.get("upstox_connected") === "true";
  const brokerError = searchParams.get("broker_error");

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader
          title={t(K.wealth.brokers.title)}
          subtitle={t(K.wealth.brokers.subtitle)}
          icon={<TrendingUp className="h-5 w-5" />}
        />

        <CommandBar>
          <CommandBarButton
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
            item={{
              key: "back-wealth",
              label: t(K.wealth.brokers.backToWealth),
              href: "/my-vault/wealth",
            }}
          />
        </CommandBar>
      </div>

      {zerodhaConnected && (
        <Alert variant="success" className="text-xs">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{t(K.wealth.brokers.zerodhaConnected)}</span>
        </Alert>
      )}

      {upstoxConnected && (
        <Alert variant="success" className="text-xs">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{t(K.wealth.brokers.upstoxConnected)}</span>
        </Alert>
      )}

      {brokerError && (
        <Alert variant="danger" className="text-xs">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {isBrokerError(brokerError)
              ? t(`wealth.brokers.errors.${brokerError}`)
              : t(K.wealth.brokers.genericError)}
          </span>
        </Alert>
      )}

      <BrokerIntegrationPanel
        initialConnections={initialConnections}
        initialInvestmentAccounts={initialInvestmentAccounts}
        onChanged={() => router.refresh()}
      />
    </div>
  );
}
