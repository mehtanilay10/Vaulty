import { Skeleton } from "@/components/ui/Skeleton";

export default function ChatLoading() {
  return (
    <div className="flex h-[calc(100dvh-11rem)] flex-col md:h-[calc(100dvh-7rem)]">
      <div className="mb-3 shrink-0 space-y-2">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-xs text-text-muted/50">/</span>
            <Skeleton className="h-3 w-14" />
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
          <div className="card flex h-full flex-col overflow-hidden p-3">
            <Skeleton className="mb-2 h-3 w-16" />
            <div className="flex-1 space-y-1.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-full rounded-md" />
              ))}
            </div>
          </div>
        </div>

        <div className="card flex min-w-0 flex-1 flex-col overflow-hidden p-0">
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
