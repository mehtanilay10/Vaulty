"use client";

import { TrendingUp } from "lucide-react";

import { BrokerIntegrationPanel } from "@/components/my-vault/wealth/BrokerIntegrationPanel";
import { Blade } from "@/components/ui/Blade";

interface BrokerIntegrationBladeProps {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

export function BrokerIntegrationBlade({ open, onClose, onChanged }: BrokerIntegrationBladeProps) {
  return (
    <Blade
      open={open}
      onClose={onClose}
      title="Stock & Mutual Fund Brokers"
      description="Connect Zerodha, Upstox, or both using your own API keys to sync holdings and trades."
      icon={<TrendingUp className="h-4 w-4" />}
      size="lg"
    >
      <BrokerIntegrationPanel onChanged={onChanged} />
    </Blade>
  );
}
