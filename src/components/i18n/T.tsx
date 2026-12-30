"use client";

import { useTranslation } from "@/i18n";
import type { TranslationKey } from "@/i18n/keys";

/**
 * Renders a translated string. Safe to use inside Server Components —
 * it is a Client Component that only receives serializable props.
 *
 * Usage: <T k="auth.signIn" /> or <T k="common.greeting" vars={{ name: "Ada" }} />
 */
export function T({ k, vars }: { k: TranslationKey; vars?: Record<string, string | number> }) {
  const { t } = useTranslation();
  return <>{t(k, vars)}</>;
}
