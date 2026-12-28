import type { Metadata } from "next";

import { DemoWorkspace } from "@/components/demo/DemoWorkspace";

export const metadata: Metadata = {
  title: "Interactive Sandbox | Vaulty",
  description:
    "Explore Vaulty's household documents, AI Q&A, multi-currency wealth ledger, live 2FA vault, reminders, and markdown notes without signing up.",
};

export default function DemoPage() {
  return <DemoWorkspace />;
}
