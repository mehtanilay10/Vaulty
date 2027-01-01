import { Lock } from "lucide-react";

import { AuthShell } from "@/components/auth/AuthShell";
import { SignInButtons } from "@/components/auth/SignInButtons";
import { T } from "@/components/i18n/T";
import { K } from "@/i18n";

function sanitizeCallbackUrl(raw?: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/dashboard";
  }
  return raw;
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  const safeCallbackUrl = sanitizeCallbackUrl(callbackUrl);

  const isDevLoginAvailable =
    process.env.NODE_ENV === "development" && Boolean(process.env.DEV_LOGIN_EMAIL);

  return (
    <AuthShell
      icon={<Lock className="h-6 w-6" />}
      title={<T k={K.auth.shell.signInTitle} />}
      description={<T k={K.auth.shell.signInDescription} />}
      footer={
        <p className="text-[12px] text-text-muted">
          <T k={K.auth.shell.protectionNote} />
        </p>
      }
    >
      <SignInButtons callbackUrl={safeCallbackUrl} showDevLogin={isDevLoginAvailable} />
    </AuthShell>
  );
}
