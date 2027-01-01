import { revalidateTag } from "next/cache";

/**
 * Purges the cached Dashboard overview data immediately after user mutations.
 * Safe to call in unit tests where Next.js's incremental cache store is absent.
 */
export function revalidateDashboardCache(): void {
  try {
    revalidateTag("dashboard", { expire: 0 });
  } catch {
    // No-op outside Next.js server request context (e.g. Vitest)
  }
}
