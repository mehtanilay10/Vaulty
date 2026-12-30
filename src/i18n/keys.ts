import { en } from "./dictionaries/en";

/**
 * Union of every valid dot-path key in the English dictionary, e.g.
 * "settings.language.title". Derived from the `as const` literal type so
 * `t()` only accepts keys that actually exist — typos fail at compile time.
 */
type KeyPaths<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : T[K] extends readonly unknown[]
      ? never
      : T[K] extends object
        ? KeyPaths<T[K], `${Prefix}${K}.`>
        : never;
}[keyof T & string];

export type TranslationKey = KeyPaths<typeof en>;

/** Signature of the `t` function exposed by `useTranslation()`. */
export type TFunc = (key: TranslationKey, vars?: Record<string, string | number>) => string;
