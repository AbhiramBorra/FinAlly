import { sourceById } from "@/lib/rag";
import type { LessonReading, Locale, Recommendation } from "@/lib/types";

type MultilingualEntry = {
  id: string;
  publisher: string;
  title: string;
  url: string;
  locales: Locale[];
  categories: Recommendation["category"][];
};

export const LEARNING_SOURCE_IDS: Record<Recommendation["category"], string[]> = {
  identification: ["irs-itin", "ssa-number-card", "cfpb-bank-accounts"],
  banking: ["cfpb-bank-accounts", "fdic-deposit-insurance", "ncua-about-credit-unions"],
  credit: ["cfpb-credit-reports", "cfpb-credit-cards"],
  remittance: ["cfpb-money-transfers", "cfpb-sending-money"],
  income: ["cfpb-ask", "cfpb-bank-accounts"],
  safety: ["cfpb-fraud", "fdic-deposit-insurance"],
  knowledge: ["cfpb-ask", "fdic-deposit-insurance"],
};

/**
 * Human-reviewed language entry points. These URLs are code-owned and never
 * accepted from model output. A language hub is used only when the publisher
 * actually lists material in that locale.
 */
const MULTILINGUAL_RESOURCES: MultilingualEntry[] = [
  {
    id: "cfpb-spanish",
    publisher: "CFPB",
    title: "Recursos financieros oficiales en español",
    url: "https://www.consumerfinance.gov/es/",
    locales: ["es"],
    categories: ["banking", "credit", "remittance", "income", "safety", "knowledge"],
  },
  {
    id: "fdic-spanish-deposit-insurance",
    publisher: "FDIC",
    title: "Seguro de depósito",
    url: "https://www.fdic.gov/espanol/deposito/",
    locales: ["es"],
    categories: ["banking", "safety", "knowledge"],
  },
  {
    id: "cfpb-chinese",
    publisher: "CFPB",
    title: "中文金融资源",
    url: "https://www.consumerfinance.gov/language/zh/",
    locales: ["zh"],
    categories: ["banking", "credit", "remittance", "income", "safety", "knowledge"],
  },
  {
    id: "cfpb-arabic",
    publisher: "CFPB",
    title: "موارد مالية رسمية باللغة العربية",
    url: "https://www.consumerfinance.gov/language/ar/",
    locales: ["ar"],
    categories: ["banking", "credit", "remittance", "income", "safety", "knowledge"],
  },
  {
    id: "cfpb-russian",
    publisher: "CFPB",
    title: "Официальные финансовые материалы на русском языке",
    url: "https://www.consumerfinance.gov/language/ru/",
    locales: ["ru"],
    categories: ["banking", "credit", "remittance", "income", "safety", "knowledge"],
  },
  {
    id: "ssa-multilingual",
    publisher: "SSA",
    title: "Social Security information in your language",
    url: "https://www.ssa.gov/multilanguage/",
    locales: ["zh", "es", "ar", "fr", "pt", "ru"],
    categories: ["identification"],
  },
  {
    id: "tas-hindi",
    publisher: "Taxpayer Advocate Service",
    title: "हिंदी में करदाता सहायता",
    url: "https://www.taxpayeradvocate.irs.gov/hi/",
    locales: ["hi"],
    categories: ["identification", "income", "knowledge"],
  },
  {
    id: "tas-french",
    publisher: "Taxpayer Advocate Service",
    title: "Aide officielle aux contribuables en français",
    url: "https://www.taxpayeradvocate.irs.gov/fr/",
    locales: ["fr"],
    categories: ["identification", "income", "knowledge"],
  },
  {
    id: "tas-portuguese",
    publisher: "Taxpayer Advocate Service",
    title: "Ajuda oficial ao contribuinte em português",
    url: "https://www.taxpayeradvocate.irs.gov/pt/",
    locales: ["pt"],
    categories: ["identification", "income", "knowledge"],
  },
];

const ENGLISH_SOURCE_NOTE: Record<Locale, string> = {
  en: "",
  zh: "权威页面为英文。上方课程已用中文解释经审核的指导。",
  hi: "प्रामाणिक पृष्ठ अंग्रेज़ी में है। ऊपर का पाठ उसकी समीक्षित जानकारी को हिन्दी में समझाता है।",
  es: "La página autoritativa está en inglés. La lección explica arriba su orientación revisada en español.",
  ar: "الصفحة المعتمدة بالإنجليزية. يشرح الدرس أعلاه إرشاداتها المُراجعة بالعربية.",
  fr: "La page de référence est en anglais. La leçon ci-dessus explique ses informations vérifiées en français.",
  bn: "প্রামাণিক পাতাটি ইংরেজিতে। উপরের পাঠে এর পর্যালোচিত নির্দেশনা বাংলায় ব্যাখ্যা করা হয়েছে।",
  pt: "A página oficial está em inglês. A aula acima explica suas orientações revisadas em português.",
  ru: "Авторитетная страница доступна на английском. Урок выше объясняет проверенные сведения на русском.",
  ur: "مستند صفحہ انگریزی میں ہے۔ اوپر کا سبق اس کی نظرثانی شدہ رہنمائی اردو میں سمجھاتا ہے۔",
};

const LANGUAGE_HUB_NOTE: Record<Locale, string> = {
  en: "This official hub lists every translated resource currently available from the CFPB.",
  zh: "这个官方入口列出了 CFPB 目前提供的所有翻译资料。",
  hi: "यह आधिकारिक केंद्र CFPB के उपलब्ध सभी अनूदित संसाधनों की सूची देता है।",
  es: "Este portal oficial reúne todos los recursos traducidos que ofrece actualmente el CFPB.",
  ar: "تسرد هذه البوابة الرسمية كل الموارد المترجمة المتاحة حاليًا من CFPB.",
  fr: "Ce portail officiel réunit toutes les ressources traduites actuellement proposées par le CFPB.",
  bn: "এই সরকারি কেন্দ্রে CFPB-এর বর্তমানে উপলভ্য সব অনূদিত উপকরণের তালিকা আছে।",
  pt: "Este portal oficial reúne todos os recursos traduzidos atualmente disponíveis no CFPB.",
  ru: "На этом официальном портале собраны все переведённые материалы CFPB, доступные сейчас.",
  ur: "اس سرکاری مرکز میں CFPB کے اس وقت دستیاب تمام ترجمہ شدہ وسائل درج ہیں۔",
};

function multilingualReadings(
  category: Recommendation["category"],
  locale: Locale,
): LessonReading[] {
  return MULTILINGUAL_RESOURCES.filter(
    (resource) => resource.locales.includes(locale) && resource.categories.includes(category),
  ).map((resource) => ({
    id: resource.id,
    title: resource.title,
    publisher: resource.publisher,
    url: resource.url,
    language: locale,
    inSelectedLanguage: true,
    note: null,
  }));
}

/** Map a recommendation's approved RAG citations into immutable readings. */
export function readingsFor(
  recommendation: Recommendation,
  locale: Locale,
): LessonReading[] {
  const localized = multilingualReadings(recommendation.category, locale);
  const sourceIds = [
    ...new Set([
      ...recommendation.sourceIds,
      ...LEARNING_SOURCE_IDS[recommendation.category],
    ]),
  ];
  const official = sourceIds.flatMap((sourceId): LessonReading[] => {
    const source = sourceById(sourceId);
    if (!source) return [];
    return [
      {
        id: source.id,
        title: source.title,
        publisher: source.publisher,
        url: source.url,
        language: "en",
        inSelectedLanguage: locale === "en",
        note:
          locale === "en"
            ? null
            : ENGLISH_SOURCE_NOTE[locale],
      },
    ];
  });

  const deduped = new Map<string, LessonReading>();
  for (const reading of [...localized, ...official]) deduped.set(reading.url, reading);

  if (deduped.size === 0) {
    deduped.set("https://www.consumerfinance.gov/language/", {
      id: "cfpb-language-hub",
      title: "CFPB multilingual financial resources",
      publisher: "CFPB",
      url: "https://www.consumerfinance.gov/language/",
      language: "en",
      inSelectedLanguage: locale === "en",
      note: locale === "en" ? null : LANGUAGE_HUB_NOTE[locale],
    });
  }

  return [...deduped.values()].slice(0, 6);
}
