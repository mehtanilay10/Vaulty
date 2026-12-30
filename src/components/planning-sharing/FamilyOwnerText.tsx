"use client";

import { intlLocaleFor, K, lookup, type TranslationKey, useTranslation } from "@/i18n";
import { en } from "@/i18n/dictionaries/en";

type Owner = { name?: string | null; email?: string | null } | null | undefined;

function ownerName(t: ReturnType<typeof useTranslation>["t"], owner: Owner): string {
  return owner?.name || owner?.email || t(K.familyPages.familyMember);
}

/** Renders a translated title containing {name}, e.g. "{name}'s Reminders". */
export function FamilyOwnerTitle({ k, owner }: { k: TranslationKey; owner: Owner }) {
  const { t } = useTranslation();
  return <>{t(k, { name: ownerName(t, owner) })}</>;
}

/** Renders a translated sentence containing {name} plus optional vars. */
export function FamilyOwnerSentence({
  k,
  owner,
  vars,
}: {
  k: TranslationKey;
  owner: Owner;
  vars?: Record<string, string | number>;
}) {
  const { t } = useTranslation();
  return <>{t(k, { name: ownerName(t, owner), ...vars })}</>;
}

/**
 * Plural base keys that have `<base>One` / `<base>Many` (and optionally
 * CLDR-category) variants in the dictionary, e.g. `familyPages.notesShared`.
 */
type PluralBaseKey =
  | "familyPages.notesShared"
  | "familyPages.activeReminders"
  | "familyPages.sharedNotesCount"
  | "familyPages.attachments";

function capitalize(category: string): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

/**
 * Renders a pluralized "{n} ..." count. The suffix is resolved from the
 * active locale's CLDR plural rules (`Intl.PluralRules`), so future
 * dictionaries can add `<base>Few`, `<base>Many`, etc. as needed.
 *
 * Lookup order for a given count:
 *   1. `<base><CLDR category>`   (e.g. `notesSharedFew` for Russian n=2)
 *   2. `<base>Other`             (explicit "other" form)
 *   3. `<base>Many`              (legacy generic-plural fallback)
 */
export function TPlural({ baseKey, n }: { baseKey: PluralBaseKey; n: number }) {
  const { t, dict, locale } = useTranslation();

  const rules = new Intl.PluralRules(intlLocaleFor(locale));
  const category = rules.select(n);

  const candidates: string[] = [];
  if (category !== "other") candidates.push(capitalize(category));
  candidates.push("Other", "Many");

  for (const suffix of candidates) {
    const key = `${baseKey}${suffix}`;
    if (lookup(dict, key) ?? lookup(en, key)) {
      return <>{t(key as TranslationKey, { n })}</>;
    }
  }
  return <>{t(`${baseKey}Many` as TranslationKey, { n })}</>;
}
