import { Skeleton } from "@/components/ui/Skeleton";

export default function DemoLoading() {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border-subtle px-6 py-3">
        <Skeleton className="h-8 w-full max-w-[1440px] mx-auto" />
      </div>
      <div className="mx-auto flex max-w-[1440px] gap-5 px-6 py-6">
        <div className="hidden w-56 space-y-2 md:block">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </div>
        <div className="flex-1 space-y-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-44 w-full rounded-xl" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
