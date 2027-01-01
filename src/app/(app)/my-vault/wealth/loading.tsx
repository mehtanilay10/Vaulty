import { Skeleton } from "@/components/ui/Skeleton";

export default function WealthLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-xs text-text-muted/50">/</span>
            <Skeleton className="h-3 w-14" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <Skeleton className="h-7 w-52" />
          </div>
        </div>
        <div className="flex gap-4 border-b border-border-subtle pb-2">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-20" />
        </div>
        <Skeleton className="-mx-3 h-[44px] w-[calc(100%+1.5rem)] rounded-none sm:-mx-4 sm:w-[calc(100%+2rem)]" />
      </div>

      {/* Wealth Summary Hero */}
      <div className="card space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-2.5 w-20" />
            </div>
          </div>
          <Skeleton className="h-5 w-10 rounded-full" />
        </div>
        <Skeleton className="h-10 w-56" />
        <div className="grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-32" />
            </div>
          ))}
        </div>
      </div>

      {/* Portfolio Allocation & Insights */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-52" />
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="card space-y-4 p-5 sm:p-6">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-[10rem_1fr]">
                  <Skeleton className="mx-auto h-36 w-36 rounded-full" />
                  <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, j) => (
                      <div key={j} className="space-y-1">
                        <div className="flex justify-between">
                          <Skeleton className="h-3.5 w-28" />
                          <Skeleton className="h-3.5 w-20" />
                        </div>
                        <Skeleton className="h-1 w-full rounded-full" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="card space-y-4 p-5 sm:p-6 xl:col-span-5">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-44" />
            </div>
            <div className="flex gap-3 border-b border-border-subtle pb-2">
              <Skeleton className="h-5 w-14" />
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-16" />
            </div>
            <Skeleton className="h-40 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}
