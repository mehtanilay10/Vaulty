import { Skeleton } from "@/components/ui/Skeleton";

export default function SettingsLoading() {
  return (
    <div className="space-y-6">
      {/* PageHeader — breadcrumbs + icon/title */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-3 w-16" />
          <span className="text-text-muted/50 text-xs">/</span>
          <Skeleton className="h-3 w-16" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <Skeleton className="h-7 w-32" />
        </div>
      </div>

      {/* Sticky mobile/tablet tab bar (hidden on xl) */}
      <div className="xl:hidden">
        <div className="flex gap-1 border-b border-border-subtle">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-t-md" />
          ))}
        </div>
        <div className="flex gap-1.5 py-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-20 rounded-full" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[15rem_minmax(0,1fr)]">
        {/* Section index sidebar — sticky nav card */}
        <div className="hidden xl:block">
          <div className="card space-y-0.5 rounded-xl p-2.5">
            <Skeleton className="mx-2.5 mb-1.5 mt-1 h-3 w-28" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-0.5">
                <Skeleton className="mx-2.5 h-9 w-[calc(100%-1.25rem)] rounded-lg" />
                {i === 0 && (
                  <div className="ml-6 space-y-1 py-1">
                    <Skeleton className="h-6 w-4/5 rounded-md" />
                    <Skeleton className="h-6 w-3/5 rounded-md" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Settings sections — stacked cards */}
        <div className="max-w-4xl space-y-5">
          <div className="card space-y-4 p-5">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-3 w-56" />
            </div>
            <div className="flex items-center gap-4 rounded-lg border border-border-subtle bg-surface-muted p-4">
              <Skeleton className="h-14 w-14 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-52" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Skeleton className="h-10 rounded-lg" />
              <Skeleton className="h-10 rounded-lg" />
            </div>
          </div>

          <div className="card space-y-4 p-5">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3 w-64" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
            </div>
          </div>

          <div className="card space-y-4 p-5">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <div className="flex justify-end border-t border-border-subtle pt-3">
              <Skeleton className="h-9 w-28 rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
