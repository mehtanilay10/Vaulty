/**
 * Supported locales for the Vaulty UI.
 *
 * To add a new language:
 * 1. Create `src/i18n/dictionaries/<locale>.ts` exporting a dictionary
 *    that `satisfies Dictionary` (import the type from `./en`).
 * 2. Register it in `src/i18n/dictionaries/index.ts`.
 * 3. Add an entry here with its English name and native name.
 */
export const locales = {
  en: {
    label: "English",
    nativeLabel: "English",
    dir: "ltr" as "ltr" | "rtl",
    // BCP-47 tag used for Intl.DateTimeFormat/NumberFormat. "en-IN" matches
    // the primary market's digit grouping (12,34,567) and date order.
    intlLocale: "en-IN",
  },
} as const;

export type Locale = keyof typeof locales;

export const defaultLocale: Locale = "en";

/** Cookie mirroring the persisted locale so the server can render it. */
export const LOCALE_COOKIE = "vaulty_locale";

export const localeKeys = Object.keys(locales) as Locale[];

export function isLocale(value: string | null | undefined): value is Locale {
  return !!value && value in locales;
}

/**
 * Maps a BCP-47 tag (e.g. "en-US", "ar-AE") to a supported Locale by
 * exact match first, then by primary language subtag.
 */
export function matchLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const normalized = tag.trim();
  if (isLocale(normalized)) return normalized;
  const primary = normalized.split("-")[0]?.toLowerCase();
  const match = localeKeys.find((locale) => locale === primary);
  return match ?? null;
}
