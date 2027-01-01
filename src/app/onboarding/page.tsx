import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { AppLockProvider } from "@/components/app-lock/AppLockProvider";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

interface OnboardingPageProps {
  searchParams: Promise<{ drive_connected?: string; drive_error?: string }>;
}

export default async function OnboardingPage({ searchParams }: OnboardingPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/auth/signin?callbackUrl=/onboarding");
  }

  const userId = session.user.id;
  const params = await searchParams;

  const [
    user,
    vault,
    driveConnection,
    gmailConnection,
    outlookConnection,
    documentCount,
    accountCount,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        onboardingCompletedAt: true,
        inboundEmailToken: true,
        inboundEmailSlug: true,
        inboundEmailEnabled: true,
      },
    }),
    prisma.passwordVault.findUnique({
      where: { userId },
      select: { isConfigured: true, appLockPinHash: true },
    }),
    prisma.storageConnection.findFirst({
      where: { userId, provider: "GOOGLE_DRIVE", status: "CONNECTED" },
      select: { id: true },
    }),
    prisma.gmailConnection.findUnique({
      where: { ownerId: userId },
      select: { id: true, status: true },
    }),
    prisma.outlookConnection.findUnique({
      where: { ownerId: userId },
      select: { id: true, status: true },
    }),
    prisma.document.count({ where: { ownerId: userId } }),
    prisma.wealthAccount.count({ where: { ownerId: userId, status: "ACTIVE" } }),
  ]);

  if (user?.onboardingCompletedAt) {
    redirect("/dashboard");
  }

  const inboundDomain = process.env.INBOUND_EMAIL_DOMAIN || "inbound.example.com";
  const initialInboundEmail =
    user?.inboundEmailToken && user?.inboundEmailSlug
      ? `${user.inboundEmailSlug}+${user.inboundEmailToken}@${inboundDomain}`
      : null;

  return (
    <AppLockProvider>
      <OnboardingWizard
        userName={session.user.name}
        userEmail={session.user.email}
        hasVault={Boolean(vault?.isConfigured)}
        hasAppLockPin={Boolean(vault?.appLockPinHash)}
        initialDriveConnected={Boolean(driveConnection) || params.drive_connected === "true"}
        driveConnectError={params.drive_error ?? null}
        hasEmailSync={
          gmailConnection?.status === "CONNECTED" || outlookConnection?.status === "CONNECTED"
        }
        initialInboundEmail={initialInboundEmail}
        initialInboundEnabled={Boolean(user?.inboundEmailEnabled)}
        documentCount={documentCount}
        accountCount={accountCount}
      />
    </AppLockProvider>
  );
}
