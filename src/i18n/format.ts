import { type Locale, locales } from "./locales";

/**
 * Locale-aware formatting helpers shared by the client provider and
 * server components. They resolve the BCP-47 tag registered for each
 * app locale (`intlLocale`, falling back to the locale code itself).
 */

export type DateInput = Date | string | number;

export function intlLocaleFor(locale: Locale): string {
  return locales[locale].intlLocale ?? locale;
}

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Equivalent of `date.toLocaleDateString()` but bound to the app locale. */
export function formatDateValue(
  locale: Locale,
  value: DateInput,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(intlLocaleFor(locale), options).format(date);
}

const DATE_TIME_DEFAULTS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
};

/** Equivalent of `date.toLocaleString()` but bound to the app locale. */
export function formatDateTimeValue(
  locale: Locale,
  value: DateInput,
  options: Intl.DateTimeFormatOptions = DATE_TIME_DEFAULTS,
): string {
  return formatDateValue(locale, value, options);
}

/** Equivalent of `n.toLocaleString()` but bound to the app locale. */
export function formatNumberValue(
  locale: Locale,
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(intlLocaleFor(locale), options).format(value);
}
