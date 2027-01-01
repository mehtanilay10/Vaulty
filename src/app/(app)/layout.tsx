import { redirect } from "next/navigation";

import { UploadProvider } from "@/app/contexts/UploadContext";
import { auth } from "@/auth";
import { AppLockProvider } from "@/components/app-lock/AppLockProvider";
import { AppLockScreen } from "@/components/app-lock/AppLockScreen";
import { AppShell } from "@/components/shell/AppShell";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { PasswordVaultProvider } from "@/lib/password-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (session?.user?.id && !session.user.onboardingCompleted) {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { onboardingCompletedAt: true },
    });
    if (user && !user.onboardingCompletedAt) {
      redirect("/onboarding");
    }
  }

  return (
    <AppLockProvider>
      <PasswordVaultProvider>
        <UploadProvider>
          <AppShell>
            <ErrorBoundary>{children}</ErrorBoundary>
          </AppShell>
        </UploadProvider>
        <AppLockScreen />
      </PasswordVaultProvider>
    </AppLockProvider>
  );
}
