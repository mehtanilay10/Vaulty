import { MIN_SECRET_LENGTH } from "@/lib/constants";

function isSet(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

function secretLongEnough(name: string): boolean {
  return (process.env[name]?.trim().length ?? 0) >= MIN_SECRET_LENGTH;
}

/**
 * Validates required and recommended environment variables at server startup.
 *
 * Hard requirements throw in production so a misconfigured deploy fails fast
 * instead of silently degrading security (e.g. unsigned webhooks, insecure
 * cookies, or unauthenticated cron endpoints). Recommended variables only
 * produce warnings because the affected features already fail closed.
 */
export function validateEnvironment(): void {
  const isProduction = process.env.NODE_ENV === "production";
  const problems: string[] = [];
  const warnings: string[] = [];

  // --- Hard requirements -------------------------------------------------
  if (!isSet("DATABASE_URL")) {
    problems.push("DATABASE_URL is not set.");
  }
  if (!secretLongEnough("AUTH_SECRET")) {
    problems.push(`AUTH_SECRET must be set with at least ${MIN_SECRET_LENGTH} characters.`);
  }
  if (!secretLongEnough("CSRF_SECRET")) {
    problems.push(
      `CSRF_SECRET must be set with at least ${MIN_SECRET_LENGTH} characters in production.`,
    );
  }

  // --- Recommended configuration ----------------------------------------
  if (!isSet("NEXTAUTH_URL") && !isSet("VERCEL_URL")) {
    warnings.push(
      "NEXTAUTH_URL/VERCEL_URL is not set; absolute URLs and Secure session cookies may be incorrect.",
    );
  }
  if (!secretLongEnough("CRON_SECRET")) {
    warnings.push(
      "CRON_SECRET is missing or too short; scheduled jobs (AI worker, reminders, sync) will reject requests.",
    );
  }
  if (!isSet("GOOGLE_CLIENT_ID") || !isSet("GOOGLE_CLIENT_SECRET")) {
    warnings.push(
      "GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET are not both set; Google Drive and Gmail integrations are unavailable.",
    );
  }
  if (!isSet("RESEND_API_KEY")) {
    warnings.push("RESEND_API_KEY is not set; transactional email is unavailable.");
  }
  if (!isSet("RESEND_INBOUND_WEBHOOK_SECRET")) {
    warnings.push(
      "RESEND_INBOUND_WEBHOOK_SECRET is not set; the inbound email webhook rejects all requests.",
    );
  }

  const microsoftIdSet = isSet("MICROSOFT_CLIENT_ID");
  const microsoftSecretSet = isSet("MICROSOFT_CLIENT_SECRET");
  if (microsoftIdSet !== microsoftSecretSet) {
    warnings.push(
      "Only one of MICROSOFT_CLIENT_ID/MICROSOFT_CLIENT_SECRET is set; Outlook integration will not work.",
    );
  }

  const hasGeminiKey = ["GEMINI_API_KEY_1", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3"].some(isSet);
  if (!hasGeminiKey) {
    warnings.push("No GEMINI_API_KEY_* is set; AI document processing is unavailable.");
  }

  const r2Keys = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"];
  const r2SetCount = r2Keys.filter(isSet).length;
  if (r2SetCount > 0 && r2SetCount < r2Keys.length) {
    warnings.push(
      "Cloudflare R2 is partially configured; set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME.",
    );
  }

  for (const warning of warnings) {
    console.warn(`[env] ${warning}`);
  }

  if (problems.length > 0) {
    const message = `[env] Missing or invalid required environment variables:\n- ${problems.join("\n- ")}`;
    if (isProduction) {
      throw new Error(message);
    }
    console.warn(message);
  }
}
