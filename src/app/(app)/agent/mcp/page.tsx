import { auth } from "@/auth";
import { McpAccessClient } from "@/components/agent/McpAccessClient";

export default async function McpAccessPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  return <McpAccessClient />;
}
