import { Skeleton } from "@/components/ui/Skeleton";

export default function SharedLoading() {
  return (
    <div className="space-y-6">
      {/* PageHeader — breadcrumbs + icon/title */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-3 w-16" />
          <span className="text-text-muted/50 text-xs">/</span>
          <Skeleton className="h-3 w-14" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <Skeleton className="h-7 w-40" />
        </div>
      </div>

      {/* Read-only info banner */}
      <div className="flex items-start gap-3 rounded-xl border border-border-subtle px-4 py-3.5">
        <Skeleton className="mt-0.5 h-4 w-4 shrink-0 rounded" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3 w-full max-w-lg" />
          <Skeleton className="h-3 w-2/3 max-w-md" />
        </div>
      </div>

      {/* SectionHeader — icon + title/description + count badge */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-4 w-4 rounded" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
        <Skeleton className="h-5 w-8 rounded-full" />
      </div>

      {/* Shared folder cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card flex flex-col justify-between space-y-4 p-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <div className="flex items-center justify-between border-t border-border-subtle pt-2.5">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-4 w-4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
