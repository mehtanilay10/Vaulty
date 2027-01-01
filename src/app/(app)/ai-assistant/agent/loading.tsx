import { Skeleton } from "@/components/ui/Skeleton";

export default function AgentLoading() {
  return (
    <div className="flex h-[calc(100dvh-11rem)] flex-col md:h-[calc(100dvh-7rem)]">
      <div className="mb-3 shrink-0 space-y-2">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-xs text-text-muted/50">/</span>
            <Skeleton className="h-3 w-16" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <Skeleton className="h-7 w-28" />
          </div>
        </div>
        <Skeleton className="-mx-3 h-[44px] w-[calc(100%+1.5rem)] rounded-none sm:-mx-4 sm:w-[calc(100%+2rem)]" />
      </div>

      <div className="flex min-h-0 flex-1 gap-2 overflow-hidden">
        <div className="hidden h-full shrink-0 md:block md:w-[35%] lg:w-[25%]">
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

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface">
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
