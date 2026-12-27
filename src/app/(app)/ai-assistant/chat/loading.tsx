import { Skeleton } from "@/components/ui/Skeleton";

export default function ChatLoading() {
  return (
    <div className="flex h-[calc(100dvh-11rem)] flex-col overflow-hidden md:h-[calc(100dvh-7rem)]">
      {/* PageHeader — breadcrumbs + icon/title + action buttons */}
      <div className="mb-3 shrink-0 space-y-2">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-text-muted/50 text-xs">/</span>
            <Skeleton className="h-3 w-14" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <Skeleton className="h-7 w-28" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="hidden h-8 w-32 rounded-lg sm:block" />
              <Skeleton className="hidden h-8 w-8 rounded-lg md:block" />
              <Skeleton className="h-8 w-20 rounded-lg sm:hidden" />
            </div>
          </div>
        </div>
        <Skeleton className="h-9 w-full rounded-lg sm:hidden" />
      </div>

      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
        {/* Session sidebar — w-72 card on md+ */}
        <div className="hidden h-full w-72 shrink-0 md:block">
          <div className="card flex h-full flex-col overflow-hidden p-0">
            <div className="space-y-2 border-b border-border-subtle p-3">
              <Skeleton className="h-9 w-full rounded-lg" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
            <div className="flex-1 space-y-1 p-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex items-center gap-2 rounded-md px-2 py-2">
                  <Skeleton className="h-4 w-4 shrink-0 rounded" />
                  <Skeleton className="h-3 w-full" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Chat panel */}
        <div className="card flex min-w-0 flex-1 flex-col overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-border-subtle p-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>

          <div className="flex flex-1 flex-col justify-end gap-4 overflow-hidden p-4 sm:p-6">
            <div className="ml-auto w-fit max-w-[85%] space-y-2 rounded-2xl rounded-br-sm bg-surface-muted px-4 py-3">
              <Skeleton className="h-3.5 w-56 max-w-full rounded" />
              <Skeleton className="h-3.5 w-40 max-w-full rounded" />
            </div>
            <div className="max-w-[90%] space-y-2">
              <Skeleton className="h-3.5 w-full rounded" />
              <Skeleton className="h-3.5 w-[92%] rounded" />
              <Skeleton className="h-3.5 w-[74%] rounded" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-6 w-28 rounded-md" />
              <Skeleton className="h-6 w-32 rounded-md" />
            </div>
          </div>

          <div className="border-t border-border-subtle p-3">
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}
