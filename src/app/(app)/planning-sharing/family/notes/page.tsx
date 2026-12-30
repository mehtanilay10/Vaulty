import { ChevronRight, Pin, StickyNote, User } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { T } from "@/components/i18n/T";
import { NoteMarkdown } from "@/components/my-vault/notes/NoteMarkdown";
import { FamilyOwnerTitle, TPlural } from "@/components/planning-sharing/FamilyOwnerText";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { K } from "@/i18n";
import { hasFamilyModuleAccess } from "@/lib/family-access";
import { getFamilySharedNotes } from "@/lib/family-service";

export const metadata = {
  title: "Family Notes | Vaulty",
  description: "Read-only notes, checklists, and pages shared by your family members.",
};

export default async function FamilyNotesPage({
  searchParams,
}: {
  searchParams: Promise<{ owner?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) return null;

  const { owner } = await searchParams;

  if (owner) {
    const hasAccess = await hasFamilyModuleAccess(session.user.id, owner, "notes");
    if (!hasAccess) notFound();
  }

  const groups = await getFamilySharedNotes(session.user.id, owner);

  return (
    <>
      <PageHeader
        title={<T k={K.familyPages.familyNotesTitle} />}
        icon={<StickyNote className="h-5 w-5 text-teal-600 dark:text-teal-400" />}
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
              icon={<StickyNote className="h-8 w-8 text-text-muted" />}
              title={<T k={K.familyPages.noNotesTitle} />}
              description={<T k={K.familyPages.noNotesDesc} />}
              action={
                <Link
                  href="/planning-sharing/family"
                  className="btn btn-primary inline-flex h-9 items-center gap-2 px-3.5 text-[13px]"
                >
                  <T k={K.familyPages.manageFamilySharing} />
                </Link>
              }
            />
          </Card>
        )}

        {groups.map((group) => {
          const owner = group.owner;
          if (!owner) return null;
          return (
            <div key={group.membershipId} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-subtle text-brand">
                    <User className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-text-primary">
                      <FamilyOwnerTitle k={K.familyPages.ownerNotesTitle} owner={owner} />
                    </h3>
                    <p className="text-xs text-text-muted">
                      <TPlural baseKey="familyPages.notesShared" n={group.notes.length} />
                    </p>
                  </div>
                </div>
                <Badge variant="default">
                  <T k={K.familyPages.readOnly} />
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {group.notes.map((note) => (
                  <Link
                    key={note.id}
                    href={`/planning-sharing/family/${owner.id}/notes`}
                    className="group block"
                  >
                    <Card className="p-4 hover:border-brand/40 transition-colors h-full flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-semibold text-text-primary group-hover:text-brand transition-colors truncate">
                            {note.title}
                          </h4>
                          {note.isPinned && (
                            <Pin className="h-3.5 w-3.5 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                        </div>
                        {note.content ? (
                          <NoteMarkdown
                            content={note.content}
                            className="mt-2 text-xs text-text-muted line-clamp-3"
                          />
                        ) : (
                          <div className="mt-2 text-xs text-text-muted">
                            <T k={K.familyPages.emptyPage} />
                          </div>
                        )}
                      </div>
                      <div className="mt-3 pt-2 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-muted">
                        <span>
                          <T k={K.familyPages.viewNote} />
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-text-muted group-hover:text-brand transition-colors" />
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
