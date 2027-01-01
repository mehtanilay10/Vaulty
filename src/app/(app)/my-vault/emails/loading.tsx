import { Skeleton } from "@/components/ui/Skeleton";

export default function EmailsLoading() {
  return (
    <div className="flex h-[calc(100dvh-11rem)] flex-col md:h-[calc(100dvh-7rem)]">
      <div className="mb-3 shrink-0 space-y-2">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-xs text-text-muted/50">/</span>
            <Skeleton className="h-3 w-12" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <Skeleton className="h-7 w-28" />
          </div>
        </div>
        <Skeleton className="-mx-3 h-[44px] w-[calc(100%+1.5rem)] rounded-none sm:-mx-4 sm:w-[calc(100%+2rem)]" />
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-border-subtle bg-surface">
        <div className="flex w-full shrink-0 flex-col divide-y divide-border-subtle border-r border-border-subtle md:w-[35%] lg:w-[25%]">
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-16" />
          </div>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-12" />
              </div>
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>

        <div className="hidden flex-1 flex-col gap-4 p-6 md:flex">
          <div className="space-y-2 border-b border-border-subtle pb-4">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-3.5 w-48" />
          </div>
          <div className="space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}
