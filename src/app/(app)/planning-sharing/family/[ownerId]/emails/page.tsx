import { Inbox, Paperclip, Star, User } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { T } from "@/components/i18n/T";
import { FamilyOwnerTitle } from "@/components/planning-sharing/FamilyOwnerText";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDateValue, K } from "@/i18n";
import { hasFamilyModuleAccess } from "@/lib/family-access";
import { getFamilySharedEmails } from "@/lib/family-service";

export default async function FamilyOwnerEmailsPage({
  params,
}: {
  params: Promise<{ ownerId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) return null;

  const { ownerId } = await params;
  if (!ownerId || typeof ownerId !== "string") notFound();

  const hasAccess = await hasFamilyModuleAccess(session.user.id, ownerId, "emails");
  if (!hasAccess) notFound();

  const groups = await getFamilySharedEmails(session.user.id, ownerId);

  return (
    <>
      <PageHeader
        title={<T k={K.family.modules.emails.label} />}
        icon={<Inbox className="h-5 w-5 text-sky-600 dark:text-sky-400" />}
        actions={
          <Link
            href="/planning-sharing/family"
            className="btn btn-secondary inline-flex h-9 items-center gap-2 px-3.5 text-[13px]"
          >
            <T k={K.familyPages.manageFamily} />
          </Link>
        }
      />

      <div className="mt-6 space-y-6">
        {groups.length === 0 && (
          <Card>
            <EmptyState
              icon={<Inbox className="h-6 w-6" />}
              title="No shared emails"
              description="No synced emails are available for this shared space."
              action={
                <Link
                  href="/planning-sharing/family"
                  className="btn btn-primary inline-flex h-9 items-center gap-2 px-3.5 text-[13px]"
                >
                  <T k={K.familyPages.manageFamily} />
                </Link>
              }
            />
          </Card>
        )}

        {groups.map((group) => (
          <div key={group.membershipId} className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-text-muted">
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-text-primary">
                    <FamilyOwnerTitle k={K.family.modules.emails.label} owner={group.owner} />
                  </h2>
                  <p className="text-xs text-text-muted">
                    {group.emails.length} {group.emails.length === 1 ? "email" : "emails"}
                  </p>
                </div>
              </div>
              <Badge variant="info">
                <T k={K.familyPages.readOnly} />
              </Badge>
            </div>

            {group.emails.length === 0 ? (
              <Card>
                <p className="text-xs text-text-muted">No synced emails yet.</p>
              </Card>
            ) : (
              <Card className="divide-y divide-border-subtle overflow-hidden p-0">
                {group.emails.map((email) => (
                  <div key={email.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-text-primary">
                          {email.fromName || email.fromAddress}
                        </span>
                        <Badge variant="default">{email.sourceProvider}</Badge>
                        {email.isStarred && (
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 shrink-0" />
                        )}
                        {email.hasAttachments && (
                          <Paperclip className="h-3.5 w-3.5 text-text-muted shrink-0" />
                        )}
                      </div>
                      <p className="truncate text-xs font-medium text-text-primary">
                        {email.subject || "(No subject)"}
                      </p>
                      {email.snippet && (
                        <p className="line-clamp-1 text-[11px] text-text-muted">{email.snippet}</p>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-text-muted">
                      {formatDateValue("en", email.receivedAt)}
                    </span>
                  </div>
                ))}
              </Card>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
