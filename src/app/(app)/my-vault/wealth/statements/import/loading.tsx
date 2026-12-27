import { Skeleton } from "@/components/ui/Skeleton";

export default function StatementImportLoading() {
  return (
    <div className="space-y-6">
      {/* Decryption info callout */}
      <div className="flex items-start gap-3.5 rounded-2xl border border-border-subtle bg-surface-muted/40 p-4 sm:p-5">
        <Skeleton className="mt-0.5 h-9 w-9 shrink-0 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-64 max-w-full" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>

      {/* Upload & configuration card */}
      <div className="card space-y-6 p-5 sm:p-6">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3 w-80 max-w-full" />
        </div>

        {/* Dropzone */}
        <div className="rounded-2xl border-2 border-dashed border-border-subtle p-6 sm:p-8">
          <div className="flex flex-col items-center justify-center gap-2.5">
            <Skeleton className="h-12 w-12 rounded-2xl" />
            <div className="space-y-1.5 text-center">
              <Skeleton className="mx-auto h-4 w-48" />
              <Skeleton className="mx-auto h-3 w-64 max-w-full" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
