import { Skeleton } from "@/components/ui/Skeleton";

export default function CredentialsLoading() {
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-text-muted/50 text-xs">/</span>
            <Skeleton className="h-3 w-20" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <Skeleton className="h-7 w-40" />
          </div>
        </div>
        <Skeleton className="-mx-3 h-[44px] w-[calc(100%+1.5rem)] rounded-none sm:-mx-4 sm:w-[calc(100%+2rem)]" />
      </div>

      {/* 3 Tabs (py-2.5 ≈ h-10) with count badges */}
      <div className="flex gap-1 border-b border-border-subtle px-1">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center gap-2 rounded-t-md px-3.5 py-2.5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-4 w-7 rounded-full" />
          </div>
        ))}
      </div>

      {/* Toolbar surface */}
      <div className="toolbar-surface flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-56 rounded-lg" />
          <Skeleton className="h-4 w-24" />
        </div>
        <Skeleton className="h-8 w-36 rounded-lg" />
      </div>

      {/* Expandable credential rows */}
      <div className="grid grid-cols-1 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="card flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3.5">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
