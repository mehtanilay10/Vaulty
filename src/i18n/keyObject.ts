import { en } from "./dictionaries/en";

type KeyTree<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : T[K] extends readonly unknown[]
      ? never
      : T[K] extends object
        ? KeyTree<T[K], `${Prefix}${K}.`>
        : never;
};

function buildKeyTree(node: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      out[key] = path;
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      out[key] = buildKeyTree(value as Record<string, unknown>, path);
    }
  }
  return out;
}

/**
 * Enum-style access to every translation key, e.g. `t(K.settings.language.title)`.
 * Derived directly from `en` at runtime and typed with literal dot-paths so
 * it stays in sync with `src/i18n/dictionaries/en.ts` with zero codegen.
 */
export const K = buildKeyTree(en) as KeyTree<typeof en>;
