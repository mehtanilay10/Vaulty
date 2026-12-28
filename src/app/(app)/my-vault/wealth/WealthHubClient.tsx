"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

import { WealthTabsContext } from "@/components/my-vault/wealth/WealthSubNav";
import { isPhysicalAssetType } from "@/lib/wealth";

import { AccountsClient } from "./accounts/AccountsClient";
import { AssetsClient } from "./assets/AssetsClient";
import { WealthClient, type WealthClientProps } from "./WealthClient";

type WealthView = "overview" | "accounts" | "assets";

export function WealthHubClient(props: WealthClientProps) {
  const searchParams = useSearchParams();
  const viewParam = searchParams.get("view");
  const activeView: WealthView =
    viewParam === "accounts" || viewParam === "assets" ? viewParam : "overview";

  const onSelect = useCallback((href: string) => {
    const params = new URLSearchParams(window.location.search);
    const view =
      href === "/my-vault/wealth/accounts"
        ? "accounts"
        : href === "/my-vault/wealth/assets"
          ? "assets"
          : null;
    if (view) {
      params.set("view", view);
    } else {
      params.delete("view");
    }
    const query = params.toString();
    window.history.pushState(null, "", query ? `/my-vault/wealth?${query}` : "/my-vault/wealth");
  }, []);

  const tabsValue = useMemo(
    () => ({
      activeHref: activeView === "overview" ? "/my-vault/wealth" : `/my-vault/wealth/${activeView}`,
      onSelect,
    }),
    [activeView, onSelect],
  );

  const physicalAssets = useMemo(
    () => props.accounts.filter((account) => isPhysicalAssetType(account.type)),
    [props.accounts],
  );

  return (
    <WealthTabsContext.Provider value={tabsValue}>
      {activeView === "accounts" ? (
        <AccountsClient accounts={props.accounts} />
      ) : activeView === "assets" ? (
        <AssetsClient assets={physicalAssets} />
      ) : (
        <WealthClient {...props} />
      )}
    </WealthTabsContext.Provider>
  );
}
