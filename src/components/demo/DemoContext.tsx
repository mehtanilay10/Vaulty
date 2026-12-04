"use client";

import { createContext, useContext } from "react";

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

export interface DemoContextValue {
  isDemo: boolean;
  activePath: string;
  navigate: (href: string) => void;
  demoUser: DemoUser | null;
  resetDemo?: () => void;
}

const DEFAULT_DEMO_CONTEXT: DemoContextValue = {
  isDemo: false,
  activePath: "",
  navigate: () => {},
  demoUser: null,
};

const DemoContext = createContext<DemoContextValue>(DEFAULT_DEMO_CONTEXT);

export function DemoProvider({
  value,
  children,
}: {
  value: DemoContextValue;
  children: React.ReactNode;
}) {
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoContextValue {
  return useContext(DemoContext);
}
