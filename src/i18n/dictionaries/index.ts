import { type Dictionary, en } from "./en";

export type { Dictionary };
export { en };

/**
 * Locale → dictionary registry.
 *
 * To add a language:
 * 1. Create `<locale>.ts` next to this file:
 *      import type { Dictionary } from "./en";
 *      export const ar: Dictionary = { ... } // must satisfy Dictionary
 * 2. Import it here and add it to `dictionaries` below.
 * 3. Register the locale in `../locales.ts`.
 */
export const dictionaries: Record<string, Dictionary> = {
  en,
};
