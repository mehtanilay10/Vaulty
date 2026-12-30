import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { FamilyAcceptClient } from "@/components/planning-sharing/family/FamilyAcceptClient";
import { K, TranslationKey } from "@/i18n";
import { FamilyServiceError, getFamilyInvitationByToken } from "@/lib/family-service";

function InvalidInvitation({ title, message }: { title: TranslationKey; message: TranslationKey }) {
  return (
    <FamilyAcceptClient
      token=""
      invitation={null}
      currentEmail={null}
      emailMatches={false}
      error={{ title, message }}
    />
  );
}

export default async function FamilyAcceptPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const session = await auth();
  const { token } = await searchParams;

  if (!token) {
    return (
      <InvalidInvitation
        title={K.family.accept.errMissingTitle}
        message={K.family.accept.errMissingMsg}
      />
    );
  }

  if (!session?.user?.id) {
    redirect(
      `/auth/signin?callbackUrl=${encodeURIComponent(`/planning-sharing/family/accept?token=${token}`)}`,
    );
  }

  let result: Awaited<ReturnType<typeof getFamilyInvitationByToken>> | null = null;
  let loadError: { title: TranslationKey; message: TranslationKey } | null = null;

  try {
    result = await getFamilyInvitationByToken(session.user.id, session.user.email, token);
  } catch (error) {
    if (error instanceof FamilyServiceError) {
      loadError = {
        title:
          error.code === "OWN_INVITATION"
            ? K.family.accept.errOwnTitle
            : K.family.accept.errUnavailableTitle,
        message: error.message as TranslationKey,
      };
    } else {
      console.error("Failed to load family invitation:", error);
      loadError = {
        title: K.family.accept.errUnavailableTitle,
        message: K.family.accept.errLoadMsg,
      };
    }
  }

  if (loadError) {
    return <InvalidInvitation title={loadError.title} message={loadError.message} />;
  }

  return (
    <FamilyAcceptClient
      token={token}
      invitation={result!.invitation}
      currentEmail={session.user.email ?? null}
      emailMatches={result!.emailMatches}
      error={null}
    />
  );
}
