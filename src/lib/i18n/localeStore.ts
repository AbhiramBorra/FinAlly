import { isLocale, type Locale } from "@/lib/types";
import { LOCALE_META } from "./locales";

/**
 * localStorage is an external system, so the locale lives in a tiny external
 * store read through useSyncExternalStore. That avoids a hydration mismatch
 * (server always renders "en") without a setState-in-effect bootstrap.
 */

const STORAGE_KEY = "landing.locale";
const listeners = new Set<() => void>();
let cached: Locale | null = null;

function read(): Locale {
  if (typeof window === "undefined") return "en";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (isLocale(stored)) return stored;

  // First visit: honour the browser's language before defaulting to English.
  // Someone arriving in a new country should not have to hunt for their
  // language in a list of ten before the app says anything they understand.
  const candidates = typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]);
  for (const tag of candidates) {
    const base = tag?.split("-")[0]?.toLowerCase();
    if (isLocale(base)) return base;
  }
  return "en";
}

/** Keep `lang` and `dir` on <html> in step with the active locale. */
function applyDocumentLocale(locale: Locale) {
  if (typeof document === "undefined") return;
  const meta = LOCALE_META[locale];
  document.documentElement.lang = meta.bcp47;
  document.documentElement.dir = meta.dir;
}

export function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function getSnapshot(): Locale {
  if (cached === null) {
    cached = read();
    applyDocumentLocale(cached);
  }
  return cached;
}

export function getServerSnapshot(): Locale {
  return "en";
}

export function writeLocale(locale: Locale): void {
  if (cached === locale) return;
  cached = locale;
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, locale);
  applyDocumentLocale(locale);
  for (const listener of listeners) listener();
}
