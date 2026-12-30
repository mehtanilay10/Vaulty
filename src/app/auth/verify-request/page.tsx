import { Mail } from "lucide-react";
import Link from "next/link";

import { AuthShell } from "@/components/auth/AuthShell";
import { T } from "@/components/i18n/T";
import { K } from "@/i18n";

export default async function VerifyRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;

  return (
    <AuthShell
      icon={<Mail className="h-6 w-6" />}
      title={<T k={K.auth.verifyRequest.title} />}
      description={
        <>
          <T k={K.auth.verifyRequest.sentTo} />{" "}
          <span className="font-semibold text-text-primary">
            {email || <T k={K.auth.verifyRequest.yourInbox} />}
          </span>
          <T k={K.auth.verifyRequest.expires} />
        </>
      }
      footer={
        <Link
          href="/auth/signin"
          className="text-[12px] font-medium text-brand transition-colors hover:text-brand-hover hover:underline"
        >
          <T k={K.auth.backToSignIn} />
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-border-subtle bg-surface-muted p-4 text-[12px] leading-relaxed text-text-secondary">
          <p className="font-semibold text-text-primary">
            <T k={K.auth.verifyRequest.whatNext} />
          </p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-text-muted">
            <li>
              <T k={K.auth.verifyRequest.step1} />
            </li>
            <li>
              <T k={K.auth.verifyRequest.step2} />
            </li>
            <li>
              <T k={K.auth.verifyRequest.step3} />
            </li>
          </ol>
        </div>

        <Link href="/auth/signin" className="btn btn-secondary h-10 w-full text-[13px]">
          <T k={K.auth.verifyRequest.useDifferentMethod} />
        </Link>
      </div>
    </AuthShell>
  );
}
