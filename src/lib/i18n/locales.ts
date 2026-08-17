import type { Locale } from "@/lib/types";

export type TextDirection = "ltr" | "rtl";

export interface LocaleMeta {
  /** Name in the language itself — what the user actually looks for. */
  label: string;
  /** Name in English, for the secondary line and for prompts to the model. */
  english: string;
  /** The word "Welcome", used as a legibility preview on the language picker. */
  sample: string;
  flag: string;
  dir: TextDirection;
  /** BCP-47 tag for `lang`, Intl formatting and speech synthesis. */
  bcp47: string;
}

/**
 * The ten most-spoken languages in the world by total speakers.
 *
 * Flags are a deliberate simplification: a language is not a country, and
 * several of these are spoken across many. They exist as a visual anchor on
 * the picker only — the native-language label is the actual identifier.
 */
export const LOCALE_META: Record<Locale, LocaleMeta> = {
  en: { label: "English", english: "English", sample: "Welcome", flag: "🇺🇸", dir: "ltr", bcp47: "en-US" },
  zh: { label: "中文", english: "Mandarin Chinese", sample: "欢迎", flag: "🇨🇳", dir: "ltr", bcp47: "zh-CN" },
  hi: { label: "हिन्दी", english: "Hindi", sample: "स्वागत है", flag: "🇮🇳", dir: "ltr", bcp47: "hi-IN" },
  es: { label: "Español", english: "Spanish", sample: "Bienvenido", flag: "🇪🇸", dir: "ltr", bcp47: "es-ES" },
  ar: { label: "العربية", english: "Arabic", sample: "أهلاً بك", flag: "🇸🇦", dir: "rtl", bcp47: "ar" },
  fr: { label: "Français", english: "French", sample: "Bienvenue", flag: "🇫🇷", dir: "ltr", bcp47: "fr-FR" },
  bn: { label: "বাংলা", english: "Bengali", sample: "স্বাগতম", flag: "🇧🇩", dir: "ltr", bcp47: "bn-BD" },
  pt: { label: "Português", english: "Portuguese", sample: "Bem-vindo", flag: "🇧🇷", dir: "ltr", bcp47: "pt-BR" },
  ru: { label: "Русский", english: "Russian", sample: "Добро пожаловать", flag: "🇷🇺", dir: "ltr", bcp47: "ru-RU" },
  ur: { label: "اردو", english: "Urdu", sample: "خوش آمدید", flag: "🇵🇰", dir: "rtl", bcp47: "ur-PK" },
};

export const localeDir = (locale: Locale): TextDirection => LOCALE_META[locale].dir;
export const isRTL = (locale: Locale): boolean => LOCALE_META[locale].dir === "rtl";

/** English name of the language, for instructing the model which to write in. */
export const languageName = (locale: Locale): string => LOCALE_META[locale].english;
