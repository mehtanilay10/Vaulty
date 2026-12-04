import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/shell/AppShell";
import { UploadProvider } from "@/app/contexts/UploadContext";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { AppLockProvider } from "@/components/app-lock/AppLockProvider";
import { AppLockScreen } from "@/components/app-lock/AppLockScreen";
import { PasswordVaultProvider } from "@/lib/password-context";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (session?.user?.id) {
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
