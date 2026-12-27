import { Skeleton } from "@/components/ui/Skeleton";

export default function RemindersCalendarLoading() {
  return (
    <div className="space-y-5">
      {/* PageHeader — breadcrumbs + title + view-toggle actions (no command bar) */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-text-muted/50 text-xs">/</span>
            <Skeleton className="h-3 w-20" />
            <span className="text-text-muted/50 text-xs">/</span>
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-8 w-36 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Month navigation + filter pills card */}
      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-8 w-14 rounded-lg" />
          <Skeleton className="h-8 w-8 rounded-lg" />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Skeleton className="h-7 w-16 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
      </div>

      {/* Calendar grid — weekday header + 35 day cells (min-h 92/112px) */}
      <div className="card overflow-hidden p-0">
        <div className="grid grid-cols-7 border-b border-border-subtle bg-surface-muted/60 px-2 py-2.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="mx-auto h-3 w-8" />
          ))}
        </div>
        <div className="grid grid-cols-7 divide-x divide-y divide-border-subtle">
          {Array.from({ length: 35 }).map((_, i) => (
            <div
              key={i}
              className="flex min-h-[92px] flex-col justify-between p-1.5 sm:min-h-[112px]"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="h-6 w-6 rounded-full" />
                {i % 5 === 0 && <Skeleton className="h-2.5 w-4" />}
              </div>
              <div className="mt-1 space-y-1">
                {i % 4 === 0 && <Skeleton className="h-4 w-full rounded" />}
                {i % 7 === 0 && <Skeleton className="h-4 w-4/5 rounded" />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
