import { Skeleton } from "@/components/ui/Skeleton";

export default function DocumentDetailLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <span className="text-xs text-text-muted/50">/</span>
            <Skeleton className="h-3 w-20" />
            <span className="text-xs text-text-muted/50">/</span>
            <Skeleton className="h-3 w-28" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <Skeleton className="h-7 w-72 max-w-full" />
          </div>
        </div>
        <Skeleton className="-mx-3 h-[44px] w-[calc(100%+1.5rem)] rounded-none sm:-mx-4 sm:w-[calc(100%+2rem)]" />
      </div>

      {/* Unified Tabbed Viewer (Document status | Original document | Summary | Interpretation | Text) */}
      <div className="card overflow-hidden p-0">
        <div className="flex gap-4 border-b border-border-subtle px-5 py-3">
          <Skeleton className="h-6 w-28 rounded" />
          <Skeleton className="h-6 w-32 rounded" />
          <Skeleton className="h-6 w-20 rounded" />
          <Skeleton className="h-6 w-28 rounded" />
          <Skeleton className="h-6 w-16 rounded" />
        </div>
        <div className="p-4 sm:p-5">
          <Skeleton className="h-[74vh] min-h-[560px] w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
