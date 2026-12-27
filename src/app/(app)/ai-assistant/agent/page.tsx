import { auth } from "@/auth";
import { VaultyAgentClient } from "@/components/ai-assistant/agent/VaultyAgentClient";

export default async function VaultyAgentPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  return <VaultyAgentClient />;
}
