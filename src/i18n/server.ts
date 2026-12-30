import { cookies } from "next/headers";

import { dictionaries, en } from "./dictionaries";
import type { TFunc, TranslationKey } from "./keys";
import { defaultLocale, type Locale, LOCALE_COOKIE, matchLocale } from "./locales";
import { interpolate, lookup } from "./translate";

/**
 * Server-only helpers. Import via `@/i18n/server` — never from client code
 * (this module pulls in `next/headers`).
 */

/** Locale stored in the request cookie, falling back to the default. */
export async function getRequestLocale(): Promise<Locale> {
  const store = await cookies();
  const raw = store.get(LOCALE_COOKIE)?.value;
  return matchLocale(raw ? decodeURIComponent(raw) : null) ?? defaultLocale;
}

/**
 * Server-side translation helper for Server Components and `generateMetadata`.
 * Resolves the request cookie locale unless an explicit `locale` is passed.
 */
export async function getTranslations(explicitLocale?: Locale): Promise<{
  locale: Locale;
  t: TFunc;
}> {
  const locale = explicitLocale ?? (await getRequestLocale());
  const dict = dictionaries[locale] ?? en;
  const t: TFunc = (key: TranslationKey, vars?: Record<string, string | number>) => {
    const translated =
      lookup(dict, key) ?? (locale !== defaultLocale ? lookup(en, key) : undefined);
    return interpolate(translated ?? key, vars);
  };
  return { locale, t };
}
