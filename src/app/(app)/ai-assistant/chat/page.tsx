import { auth } from "@/auth";
import { ChatClient } from "@/components/ai-assistant/chat/ChatClient";
import { prisma } from "@/lib/prisma";

export default async function ChatPage() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = session.user;

  const chatSessions = await prisma.chatSession.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: { id: true, title: true, updatedAt: true },
  });

  const serializedSessions = chatSessions.map((s) => ({
    id: s.id,
    title: s.title,
    updatedAt: s.updatedAt.toISOString(),
  }));

  return (
    <>
      <ChatClient sessions={serializedSessions} />
    </>
  );
}
