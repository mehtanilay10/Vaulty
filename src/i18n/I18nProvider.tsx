"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

import { dictionaries, type Dictionary } from "./dictionaries";
import { en } from "./dictionaries/en";
import { type DateInput, formatDateTimeValue, formatDateValue, formatNumberValue } from "./format";
import type { TranslationKey } from "./keys";
import {
  defaultLocale,
  isLocale,
  type Locale,
  LOCALE_COOKIE,
  locales,
  matchLocale,
} from "./locales";
import { interpolate, lookup } from "./translate";

const STORAGE_KEY = "vaulty-locale";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const LOCALE_EVENT = "vaulty:locale-change";

export { lookup };

function readStoredLocale(): Locale | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {}
  const prefix = `${LOCALE_COOKIE}=`;
  const cookieRow = document.cookie.split("; ").find((row) => row.startsWith(prefix));
  const cookie = cookieRow ? cookieRow.slice(prefix.length) : undefined;
  return (
    matchLocale(cookie ? decodeURIComponent(cookie) : null) ??
    matchLocale(window.navigator.language)
  );
}

// The locale lives outside React (localStorage + cookie), so we read it
// through useSyncExternalStore. getServerSnapshot returns the locale the
// server rendered with (read from the cookie in the root layout), so SSR
// HTML and the hydration snapshot agree; the client snapshot then applies
// any localStorage override without a cascading render.
function subscribe(onStoreChange: () => void): () => void {
  window.addEventListener(LOCALE_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(LOCALE_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getSnapshot(): Locale {
  return readStoredLocale() ?? defaultLocale;
}

function fallbackT(key: TranslationKey, vars?: Record<string, string | number>): string {
  const template = lookup(en, key) ?? key;
  return interpolate(template, vars);
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** Active dictionary for the current locale. */
  dict: Dictionary;
  /**
   * Translate a dot-path key (e.g. "settings.language.title") with
   * optional `{var}` interpolation. Falls back to English, then to the
   * key itself if the string is missing everywhere.
   */
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  /** Locale-aware `Date#toLocaleDateString()` equivalent. */
  formatDate: (value: DateInput, options?: Intl.DateTimeFormatOptions) => string;
  /** Locale-aware `Date#toLocaleString()` equivalent (date + time). */
  formatDateTime: (value: DateInput, options?: Intl.DateTimeFormatOptions) => string;
  /** Locale-aware `Number#toLocaleString()` equivalent. */
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  /** Locale resolved from the request cookie on the server, if any. */
  initialLocale?: Locale | null;
}) {
  const serverLocale = initialLocale ?? defaultLocale;
  const getServerSnapshot = useCallback(() => serverLocale, [serverLocale]);
  const locale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locales[locale].dir;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {}
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(next)}; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax${secure}`;
    window.dispatchEvent(new CustomEvent(LOCALE_EVENT, { detail: next }));
  }, []);

  const dict = useMemo<Dictionary>(() => dictionaries[locale] ?? en, [locale]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      const translated =
        lookup(dict, key) ?? (locale !== defaultLocale ? lookup(en, key) : undefined);
      const template = translated ?? key;
      return interpolate(template, vars);
    },
    [dict, locale],
  );

  const formatDate = useCallback(
    (value: DateInput, options?: Intl.DateTimeFormatOptions) =>
      formatDateValue(locale, value, options),
    [locale],
  );
  const formatDateTime = useCallback(
    (value: DateInput, options?: Intl.DateTimeFormatOptions) =>
      formatDateTimeValue(locale, value, options),
    [locale],
  );
  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) =>
      formatNumberValue(locale, value, options),
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, dict, t, formatDate, formatDateTime, formatNumber }),
    [locale, setLocale, dict, t, formatDate, formatDateTime, formatNumber],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useTranslation must be used within <I18nProvider>");
  return ctx;
}

/** Non-throwing variant for components that may render outside the provider. */
export function useTranslationSafe(): I18nContextValue {
  return (
    useContext(I18nContext) ?? {
      locale: defaultLocale,
      setLocale: () => {},
      dict: en,
      t: fallbackT,
      formatDate: (value, options) => formatDateValue(defaultLocale, value, options),
      formatDateTime: (value, options) => formatDateTimeValue(defaultLocale, value, options),
      formatNumber: (value, options) => formatNumberValue(defaultLocale, value, options),
    }
  );
}
