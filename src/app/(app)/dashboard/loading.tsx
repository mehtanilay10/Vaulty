import { Skeleton } from "@/components/ui/Skeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      {/* PageHeader — icon + title only (no breadcrumbs or command bar on dashboard) */}
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
        <Skeleton className="h-7 w-32" />
      </div>

      {/* LifeAdminChecklist — header strip + 5 readiness columns */}
      <div className="card overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-surface-muted/40 px-5 py-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-10" />
            <div className="space-y-1">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-2.5 w-56" />
            </div>
          </div>
          <Skeleton className="h-1.5 w-28 rounded-full" />
        </div>
        <div className="grid grid-cols-1 divide-y divide-border-subtle sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2 p-4">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-4 w-4 shrink-0 rounded-full" />
                <Skeleton className="h-3.5 w-28" />
              </div>
              <Skeleton className="ml-[26px] h-2.5 w-36 max-w-full" />
            </div>
          ))}
        </div>
      </div>

      {/* Responsive Module Grid — 3 cards row 1 + 2 cards row 2 on desktop */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-6">
        {Array.from({ length: 5 }).map((_, cardIndex) => (
          <div
            key={cardIndex}
            className={`card flex flex-col overflow-hidden p-0 ${
              cardIndex < 3
                ? "lg:col-span-2"
                : cardIndex === 4
                  ? "md:col-span-2 lg:col-span-3"
                  : "lg:col-span-3"
            }`}
          >
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-7 w-7 rounded-md" />
                <div className="space-y-1">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-2.5 w-20" />
                </div>
              </div>
              <Skeleton className="h-3.5 w-10" />
            </div>

            <div className="flex flex-1 flex-col space-y-4 p-5">
              {cardIndex === 1 ? (
                <>
                  <div className="space-y-2.5">
                    <Skeleton className="h-2.5 w-24" />
                    <Skeleton className="h-8 w-40" />
                    <Skeleton className="h-1.5 w-full rounded-full" />
                    <div className="grid grid-cols-2 gap-2">
                      <Skeleton className="h-12 rounded-lg" />
                      <Skeleton className="h-12 rounded-lg" />
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-border-subtle pt-3">
                    <Skeleton className="h-10 w-full rounded-lg" />
                    <Skeleton className="h-10 w-full rounded-lg" />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border-subtle bg-surface-muted/45 p-2.5">
                    <Skeleton className="h-9 rounded" />
                    <Skeleton className="h-9 rounded" />
                    <Skeleton className="h-9 rounded" />
                  </div>
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-10 w-full rounded-lg" />
                    <Skeleton className="h-10 w-full rounded-lg" />
                    <Skeleton className="h-10 w-full rounded-lg" />
                  </div>
                </>
              )}
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
