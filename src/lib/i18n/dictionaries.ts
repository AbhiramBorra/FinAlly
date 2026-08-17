import type { Locale } from "@/lib/types";
import { en, type Dict, type DictKey } from "./locales/en";
import { zh } from "./locales/zh";
import { hi } from "./locales/hi";
import { es } from "./locales/es";
import { ar } from "./locales/ar";
import { fr } from "./locales/fr";
import { bn } from "./locales/bn";
import { pt } from "./locales/pt";
import { ru } from "./locales/ru";
import { ur } from "./locales/ur";

/**
 * UI dictionary: one key set, ten locales.
 *
 * English is the only complete dictionary and every other locale is a Partial
 * of it. That is what makes adding a language a non-breaking change — a new
 * locale can ship with ten keys translated and the rest fall back, rather than
 * blocking the build until all 122 are done.
 */
export const DICTIONARIES: Record<Locale, Partial<Dict>> = {
  en,
  zh,
  hi,
  es,
  ar,
  fr,
  bn,
  pt,
  ru,
  ur,
};

export type { Dict, DictKey };
export { en };

/** Translation coverage per locale — surfaced in the language picker. */
export function translationCoverage(locale: Locale): number {
  const total = Object.keys(en).length;
  const provided = Object.keys(DICTIONARIES[locale] ?? {}).length;
  return Math.round((provided / total) * 100);
}
