import type { Locale } from "@/lib/types";

/**
 * Where translation actually stands, stated plainly.
 *
 * There are two different bodies of text in this app and they have different
 * coverage, so conflating them would mislead:
 *
 *  1. UI CHROME — buttons, headings, labels. Fully translated in all ten
 *     locales (see i18n/locales/*).
 *
 *  2. DOMAIN COPY — the recommendation library, readiness explanations,
 *     journey stages, life-event implications and concept kernels. These are
 *     long-form financial guidance. Writing them in ten languages without
 *     native review would mean shipping unreviewed financial advice, which is
 *     exactly the failure this product exists to avoid. So reviewed copy
 *     exists for the three locales below, and the rest fall back to English.
 *
 * With a model key configured this distinction disappears: the plan, the
 * situation summary and every agent answer are generated in the user's
 * language directly. The fallback only bites in offline mode, and when it does
 * the UI says so rather than quietly mixing languages.
 */
export const OFFLINE_DOMAIN_LOCALES: Locale[] = ["en", "hi", "es"];

export const hasOfflineDomainCopy = (locale: Locale): boolean =>
  OFFLINE_DOMAIN_LOCALES.includes(locale);
