import { ChevronRight, FileText, Folder, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { T } from "@/components/i18n/T";
import { SharedOwnerBadge } from "@/components/planning-sharing/SharedOwnerBadge";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDateValue, K } from "@/i18n";
import { getRequestLocale } from "@/i18n/server";
import { hasFamilyModuleAccess } from "@/lib/family-access";
import { getFamilySharedDocuments } from "@/lib/family-service";

export default async function FamilyOwnerDocumentsPage({
  params,
}: {
  params: Promise<{ ownerId: string }>;
}) {
  const session = await auth();
  const locale = await getRequestLocale();
  if (!session?.user?.id) return null;

  const { ownerId } = await params;

  if (!ownerId || typeof ownerId !== "string") notFound();

  const hasAccess = await hasFamilyModuleAccess(session.user.id, ownerId, "documents");
  if (!hasAccess) notFound();

  const groups = await getFamilySharedDocuments(session.user.id, ownerId);

  return (
    <>
      <PageHeader
        title={<T k={K.familyPages.documentsTitle} />}
        icon={<Folder className="h-5 w-5" />}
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
              icon={<Folder className="h-6 w-6" />}
              title={<T k={K.familyPages.noDocsTitle} />}
              description={<T k={K.familyPages.noDocsDesc} />}
              action={
                <Link
                  href="/planning-sharing/family"
                  className="btn btn-primary inline-flex h-9 items-center gap-2 px-3.5 text-[13px]"
                >
                  <T k={K.familyPages.goToFamily} />
                </Link>
              }
            />
          </Card>
        )}

        {groups.map((group) => (
          <section key={group.membershipId} className="space-y-3">
            <div className="flex items-center gap-2">
              <SharedOwnerBadge owner={group.owner} />
              <Badge variant="default" className="gap-1">
                <Lock className="h-3 w-3" />
                <T k={K.familyPages.readOnly} />
              </Badge>
            </div>

            {group.folders.length === 0 && (!group.documents || group.documents.length === 0) ? (
              <Card className="p-6 text-center text-[13px] text-text-muted">
                <T k={K.familyPages.noDocsEmpty} />
              </Card>
            ) : (
              <div className="space-y-4">
                {group.folders.length > 0 && (
                  <div className="space-y-2">
                    {group.documents && group.documents.length > 0 && (
                      <p className="text-[12px] font-semibold tracking-wider text-text-muted uppercase">
                        <T k={K.familyPages.foldersLabel} />
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {group.folders.map((folder) => (
                        <Link key={folder.id} href={`/my-vault/folders/${folder.id}`}>
                          <Card hover className="group flex h-full items-start gap-3 p-4">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-brand/15 bg-brand-subtle text-brand">
                              <Folder className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-semibold text-text-primary">
                                {folder.name}
                              </p>
                              <p className="mt-1 flex items-center gap-2 text-[11px] text-text-muted">
                                <span className="inline-flex items-center gap-1">
                                  <FileText className="h-3 w-3" />
                                  <T
                                    k={K.familyPages.filesCount}
                                    vars={{ n: folder.documentCount }}
                                  />
                                </span>
                                <span>
                                  <T
                                    k={K.familyPages.subfoldersCount}
                                    vars={{ n: folder.childCount }}
                                  />
                                </span>
                              </p>
                            </div>
                            <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5" />
                          </Card>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {group.documents && group.documents.length > 0 && (
                  <div className="space-y-2">
                    {group.folders.length > 0 && (
                      <p className="text-[12px] font-semibold tracking-wider text-text-muted uppercase">
                        <T k={K.familyPages.filesLabel} />
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {group.documents.map((doc) => (
                        <Link
                          key={doc.id}
                          href={`/planning-sharing/family/${group.owner?.id || group.ownerId}/documents/${doc.id}`}
                        >
                          <Card hover className="group flex h-full items-start gap-3 p-4">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-brand/15 bg-brand-subtle text-brand">
                              <FileText className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-semibold text-text-primary">
                                {doc.name}
                              </p>
                              <p className="mt-1 flex items-center gap-2 text-[11px] text-text-muted">
                                <span>{formatDateValue(locale, doc.createdAt)}</span>
                              </p>
                            </div>
                            <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5" />
                          </Card>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
