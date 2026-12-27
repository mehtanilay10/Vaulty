import { Skeleton } from "@/components/ui/Skeleton";

export default function AgentLoading() {
  return (
    <div className="flex h-[calc(100dvh-11rem)] md:h-[calc(100dvh-7rem)] flex-col overflow-hidden">
      {/* PageHeader — breadcrumbs + icon/title + controls */}
      <div className="shrink-0 mb-3 space-y-2">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-text-muted/50 text-xs">/</span>
            <Skeleton className="h-3 w-16" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <Skeleton className="h-7 w-28" />
            </div>
            <Skeleton className="hidden h-9 w-64 rounded-lg sm:block" />
          </div>
        </div>
        <Skeleton className="h-10 w-full rounded-lg sm:hidden" />
      </div>

      <div className="flex flex-1 min-h-0 gap-4 overflow-hidden">
        {/* Runs sidebar */}
        <div className="hidden w-72 shrink-0 md:block h-full">
          <div className="h-full rounded-xl border border-border-subtle bg-surface p-3">
            <Skeleton className="mb-3 h-3 w-12" />
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-1.5 rounded-md px-2.5 py-2">
                  <Skeleton className="h-3.5 w-4/5" />
                  <Skeleton className="h-2.5 w-2/5" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Thread card */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <div className="flex-1 min-h-0 space-y-4 overflow-y-auto p-3 sm:p-4">
            <div className="flex justify-end">
              <Skeleton className="h-10 w-56 rounded-2xl rounded-br-sm sm:w-72" />
            </div>
            <div className="flex justify-start">
              <div className="w-[88%] max-w-xl space-y-3 rounded-2xl rounded-bl-sm border border-border-subtle bg-surface p-4 shadow-2xs sm:w-[78%]">
                <Skeleton className="h-7 w-44 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-full rounded" />
                  <Skeleton className="h-3.5 w-[92%] rounded" />
                  <Skeleton className="h-3.5 w-[74%] rounded" />
                </div>
              </div>
            </div>
          </div>
          {/* Workflow launcher footer */}
          <div className="border-t border-border-subtle px-3 py-3 sm:px-4">
            <Skeleton className="mb-2 h-3 w-28" />
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-28 rounded-full" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
