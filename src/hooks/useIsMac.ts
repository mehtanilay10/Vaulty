"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

function getIsMacSnapshot(): boolean {
  if (typeof navigator === "undefined") return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

function getIsMacServerSnapshot(): boolean {
  return false;
}

export function useIsMac(): boolean {
  return useSyncExternalStore(subscribe, getIsMacSnapshot, getIsMacServerSnapshot);
}
