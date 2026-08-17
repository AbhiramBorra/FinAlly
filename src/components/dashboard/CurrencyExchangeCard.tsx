"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { api } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { LOCALE_META } from "@/lib/i18n/locales";
import { pick } from "@/lib/types";
import { Badge, Skeleton } from "@/components/ui/primitives";

type CurrencyResult =
  | {
      available: true;
      country: string;
      currency: string;
      symbol: string;
      flag: string;
      amountUsd: number;
      convertedAmount: number;
      rate: number;
      source: { kind: "live" | "snapshot"; label: string; asOf: string };
    }
  | {
      available: false;
      reason: string;
      configured?: boolean;
      country?: string;
      currency?: string;
      symbol?: string;
      flag?: string;
      message: string;
    };

const COPY = {
  title: {
    en: "Today’s exchange rate",
    zh: "今日汇率",
    hi: "आज की विनिमय दर",
    es: "Tipo de cambio de hoy",
    ar: "سعر الصرف اليوم",
    fr: "Taux de change du jour",
    bn: "আজকের বিনিময় হার",
    pt: "Câmbio de hoje",
    ru: "Сегодняшний курс",
    ur: "آج کی شرحِ تبادلہ",
  },
  live: {
    en: "Live via Currencylayer",
    zh: "Currencylayer 实时数据",
    hi: "Currencylayer से लाइव",
    es: "En vivo por Currencylayer",
    ar: "مباشر عبر Currencylayer",
    fr: "En direct via Currencylayer",
    bn: "Currencylayer থেকে লাইভ",
    pt: "Ao vivo via Currencylayer",
    ru: "Данные Currencylayer",
    ur: "Currencylayer سے لائیو",
  },
  missing: {
    en: "Add your home country to compare its currency with the U.S. dollar.",
    zh: "添加您的祖国，即可查看其货币与美元的汇率。",
    hi: "अपनी घरेलू मुद्रा की डॉलर से तुलना करने के लिए अपना देश जोड़ें।",
    es: "Agrega tu país de origen para comparar su moneda con el dólar.",
    ar: "أضف بلدك لمقارنة عملته بالدولار الأمريكي.",
    fr: "Ajoutez votre pays d’origine pour comparer sa devise au dollar.",
    bn: "ডলারের সঙ্গে তুলনা করতে আপনার নিজ দেশ যোগ করুন।",
    pt: "Adicione seu país de origem para comparar a moeda com o dólar.",
    ru: "Добавьте страну происхождения, чтобы сравнить её валюту с долларом.",
    ur: "اپنی کرنسی کا ڈالر سے موازنہ کرنے کے لیے آبائی ملک شامل کریں۔",
  },
  setup: {
    en: "Live rates need setup",
    zh: "需要设置实时汇率",
    hi: "लाइव दरों के लिए सेटअप ज़रूरी है",
    es: "Configura los tipos en vivo",
    ar: "يلزم إعداد الأسعار المباشرة",
    fr: "Configurez les taux en direct",
    bn: "লাইভ রেট সেটআপ করুন",
    pt: "Configure as taxas ao vivo",
    ru: "Настройте текущие курсы",
    ur: "لائیو ریٹس سیٹ اپ کریں",
  },
  unavailable: {
    en: "Live rate temporarily unavailable",
    zh: "实时汇率暂时不可用",
    hi: "लाइव दर अभी उपलब्ध नहीं है",
    es: "El tipo en vivo no está disponible",
    ar: "السعر المباشر غير متاح مؤقتًا",
    fr: "Taux en direct temporairement indisponible",
    bn: "লাইভ রেট সাময়িকভাবে অনুপলব্ধ",
    pt: "Taxa ao vivo indisponível",
    ru: "Текущий курс временно недоступен",
    ur: "لائیو ریٹ عارضی طور پر دستیاب نہیں",
  },
  retry: {
    en: "Try again",
    zh: "重试",
    hi: "फिर कोशिश करें",
    es: "Intentar de nuevo",
    ar: "حاول مجددًا",
    fr: "Réessayer",
    bn: "আবার চেষ্টা করুন",
    pt: "Tentar novamente",
    ru: "Повторить",
    ur: "دوبارہ کوشش کریں",
  },
} as const;

export function CurrencyExchangeCard({ onOpen }: { onOpen: () => void }) {
  const { locale, t } = useI18n();
  const [result, setResult] = useState<CurrencyResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<CurrencyResult>("/api/fx?amount=1")
      .then((data) => !cancelled && setResult(data))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  if (failed || (result && !result.available)) {
    const needsSetup = result?.available === false && result.reason === "currencylayer_not_configured";
    return (
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="fin-card-eyebrow">{pick(COPY.title, locale)}</p>
            {result?.available === false && result.country && (
              <p className="mt-1 text-[0.72rem] text-white/45">
                {result.flag} {result.country}{result.currency ? ` · USD → ${result.currency}` : ""}
              </p>
            )}
          </div>
          <Badge tone={needsSetup ? "amber" : "neutral"}>Not live</Badge>
        </div>
        <p className="mt-4 text-[1.2rem] font-semibold leading-tight tracking-[-0.03em] text-white">
          {needsSetup ? pick(COPY.setup, locale) : pick(COPY.unavailable, locale)}
        </p>
        <p className="mt-2.5 text-[0.74rem] leading-relaxed text-white/50">
          {result?.available === false ? result.message : pick(COPY.missing, locale)}
        </p>
        {!needsSetup && (
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setResult(null);
              setRefreshToken((value) => value + 1);
            }}
            className="fin-card-link mt-4"
          >
            {pick(COPY.retry, locale)} <ArrowRight aria-hidden />
          </button>
        )}
      </div>
    );
  }

  if (!result) {
    return (
      <div>
        <p className="fin-card-eyebrow">{pick(COPY.title, locale)}</p>
        <Skeleton className="mt-3 h-9 w-4/5" />
        <Skeleton className="mt-3 h-3 w-2/5" />
      </div>
    );
  }

  const fractionDigits = result.rate >= 100 ? 2 : result.rate >= 10 ? 3 : 4;
  const formattedRate = new Intl.NumberFormat(LOCALE_META[locale].bcp47, {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: result.rate < 10 ? 2 : 0,
  }).format(result.rate);
  const asOf = new Intl.DateTimeFormat(LOCALE_META[locale].bcp47, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(result.source.asOf));

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="fin-card-eyebrow">{pick(COPY.title, locale)}</p>
          <p className="mt-1 text-[0.72rem] text-white/45">
            {result.flag} {result.country} · USD → {result.currency}
          </p>
        </div>
        <Badge tone="transparent">{pick(COPY.live, locale)}</Badge>
      </div>

      <p className="mt-4 text-[clamp(1.55rem,2.5vw,2rem)] font-semibold leading-none tracking-[-0.045em] text-[#a8ff46] tabular-nums">
        $1 = {result.symbol} {formattedRate}
      </p>
      <p className="mt-2.5 text-[0.67rem] text-white/42">{result.source.label} · {asOf}</p>

      <button type="button" onClick={onOpen} className="fin-card-link mt-4">
        {t("dash.compare")} <ArrowRight aria-hidden />
      </button>
    </div>
  );
}
