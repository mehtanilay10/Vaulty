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
import type { BrokerConnectionDTO } from "@/types";

interface BrokersClientProps {
  initialConnections: BrokerConnectionDTO[];
  initialInvestmentAccounts: InvestmentAccountOption[];
}

const ERROR_MESSAGES: Record<string, string> = {
  zerodha_access_denied: "Zerodha authorization was cancelled.",
  zerodha_invalid_callback: "Invalid Zerodha OAuth callback state. Please try connecting again.",
  zerodha_missing_credentials: "Saved Zerodha API credentials are missing for this connection.",
  zerodha_connection_failed: "Failed to exchange Zerodha request token or sync portfolio.",
  zerodha_connect_failed: "Could not start Zerodha login. Check your API Key and try again.",
  upstox_access_denied: "Upstox authorization was cancelled.",
  upstox_invalid_callback: "Invalid Upstox OAuth callback state. Please try connecting again.",
  upstox_missing_credentials: "Saved Upstox API credentials are missing for this connection.",
  upstox_connection_failed: "Failed to exchange Upstox authorization code or sync portfolio.",
  upstox_connect_failed: "Could not start Upstox login. Check your Client ID and try again.",
};

export function BrokersClient({
  initialConnections,
  initialInvestmentAccounts,
}: BrokersClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const zerodhaConnected = searchParams.get("zerodha_connected") === "true";
  const upstoxConnected = searchParams.get("upstox_connected") === "true";
  const brokerError = searchParams.get("broker_error");

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader
          title="Broker Integrations"
          subtitle="Sync Zerodha and Upstox stock & mutual fund portfolios directly into Wealth."
          icon={<TrendingUp className="h-5 w-5" />}
        />

        <CommandBar>
          <CommandBarButton
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
            item={{ key: "back-wealth", label: "Back to Wealth", href: "/my-vault/wealth" }}
          />
        </CommandBar>
      </div>

      {zerodhaConnected && (
        <Alert variant="success" className="text-xs">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Zerodha connected and portfolio synced successfully.</span>
        </Alert>
      )}

      {upstoxConnected && (
        <Alert variant="success" className="text-xs">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Upstox connected and portfolio & historical trades synced successfully.</span>
        </Alert>
      )}

      {brokerError && (
        <Alert variant="danger" className="text-xs">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{ERROR_MESSAGES[brokerError] || "Broker connection failed."}</span>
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
