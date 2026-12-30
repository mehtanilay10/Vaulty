export async function register(): Promise<void> {
  // Environment validation only needs to run in the Node.js runtime; edge
  // bundles share the same env vars and do not serve the API/worker paths.
  if (process.env.NEXT_RUNTIME === "edge") {
    return;
  }

  const { validateEnvironment } = await import("@/lib/env-validation");
  validateEnvironment();
}
