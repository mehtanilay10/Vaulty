import { auth } from "@/auth";
import { McpAccessClient } from "@/components/ai-assistant/agent/McpAccessClient";

export default async function McpAccessPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  return <McpAccessClient />;
}
