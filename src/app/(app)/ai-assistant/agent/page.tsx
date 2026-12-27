import { auth } from "@/auth";
import { AgentClient } from "@/components/ai-assistant/agent/AgentClient";

export default async function VaultyAgentPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  return <AgentClient />;
}
