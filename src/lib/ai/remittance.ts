import { languageName } from "@/lib/i18n/locales";
import { pick } from "@/lib/types";
import {
  RemittanceConstraintsSchema,
  type FinancialProfile,
  type Locale,
  type RemittanceComparison,
  type RemittanceConstraints,
} from "@/lib/types";
import { LLMUnavailable, featherlessEnabled, structured } from "./client";
import { CORRIDORS, findCorridor } from "@/lib/remittance/corridors";


/* ------------------------------------------------------------------ *
 * Natural language -> constraints
 * ------------------------------------------------------------------ */

const CONSTRAINTS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "amountUsd",
    "destinationCountry",
    "maxFeeUsd",
    "maxDeliveryDays",
    "minRecipientAmount",
    "payoutMethod",
    "interpretation",
  ],
  properties: {
    amountUsd: { anyOf: [{ type: "number" }, { type: "null" }] },
    destinationCountry: {
      anyOf: [{ type: "string", enum: CORRIDORS.map((c) => c.country) }, { type: "null" }],
    },
    maxFeeUsd: { anyOf: [{ type: "number" }, { type: "null" }] },
    maxDeliveryDays: { anyOf: [{ type: "number" }, { type: "null" }] },
    minRecipientAmount: { anyOf: [{ type: "number" }, { type: "null" }] },
    payoutMethod: {
      type: "string",
      enum: ["bank_deposit", "cash_pickup", "mobile_wallet", "any"],
    },
    interpretation: {
      type: "string",
      description: "One sentence, in the user's language, restating the constraints you extracted.",
    },
  },
} as const;

export type ParsedConstraints = {
  constraints: RemittanceConstraints;
  interpretation: string;
  engine: "featherless" | "local";
};

/**
 * NOTE ON \b: JavaScript's word boundary is ASCII-only, so `\bशुक्रवार\b` never
 * matches. Latin alternatives keep \b; Devanagari ones must not use it.
 */
const IMMEDIATE = /(\b(?:today|tonight|now|instantly|immediately|hoy|ahora|ya)\b|आज|अभी|तुरंत)/i;
const TOMORROW = /(\b(?:tomorrow|mañana)\b|कल)/i;

/** Weekday names → 0..6, across the three supported languages. */
const WEEKDAYS: Array<[RegExp, number]> = [
  [/(\b(?:sunday|domingo)\b|रविवार)/i, 0],
  [/(\b(?:monday|lunes)\b|सोमवार)/i, 1],
  [/(\b(?:tuesday|martes)\b|मंगलवार)/i, 2],
  [/(\b(?:wednesday|mi[ée]rcoles)\b|बुधवार)/i, 3],
  [/(\b(?:thursday|jueves)\b|गुरुवार|बृहस्पतिवार)/i, 4],
  [/(\b(?:friday|viernes)\b|शुक्रवार)/i, 5],
  [/(\b(?:saturday|s[áa]bado)\b|शनिवार)/i, 6],
];

/** "by Friday" is a real date, not a fixed constant — resolve it against today. */
function daysUntilDeadline(text: string, now = new Date()): number | null {
  if (IMMEDIATE.test(text)) return 0;
  if (TOMORROW.test(text)) return 1;
  const explicit = text.match(
    /(?:within|in|by|में|dentro de|en)\s*(\d+)\s*(?:day|days|दिन|d[íi]as?)/i,
  );
  if (explicit) return parseInt(explicit[1], 10);
  for (const [re, target] of WEEKDAYS) {
    if (!re.test(text)) continue;
    const diff = (target - now.getDay() + 7) % 7;
    return diff === 0 ? 7 : diff; // "by Friday" on a Friday means next Friday
  }
  return null;
}

/** The send amount and a fee cap are both dollar figures — context decides which. */
const FEE_CONTEXT =
  /(fee|fees|charge|no more than|under|less than|max|maximum|below|शुल्क|अधिकतम|comisi[óo]n|m[áa]ximo|menos de)/i;

function extractSendAmount(text: string): number | null {
  const re = /\$\s?([\d][\d,]*(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  const candidates: Array<{ amount: number; feeish: boolean }> = [];
  while ((m = re.exec(text))) {
    const amount = parseFloat(m[1].replace(/,/g, ""));
    if (!Number.isFinite(amount)) continue;
    // Keep the windows tight: a fee word sits right next to its amount
    // ("$10 in fees", "fee under $8"). A wide window makes an unrelated later
    // clause disqualify the send amount.
    const before = text.slice(Math.max(0, m.index - 30), m.index);
    const after = text.slice(m.index, m.index + 18);
    candidates.push({ amount, feeish: FEE_CONTEXT.test(before) || FEE_CONTEXT.test(after) });
  }
  return candidates.find((c) => !c.feeish)?.amount ?? null;
}

function parseConstraintsLocally(
  text: string,
  profile: FinancialProfile,
  locale: Locale,
): ParsedConstraints {
  const lower = text.toLowerCase();

  const amountUsd =
    extractSendAmount(text) ?? profile.remittance.monthlyAmountUsd ?? 500;

  let country = profile.remittance.destinationCountry ?? "India";
  for (const c of CORRIDORS) if (lower.includes(c.country.toLowerCase())) country = c.country;
  const corridor = findCorridor(country) ?? CORRIDORS[0];

  // "no more than $10 in fees" / "under $5 fee"
  // The fee word can precede the amount (Hindi, Spanish) or follow it (English).
  const feeM =
    text.match(
      /(?:no more than|under|less than|max(?:imum)?|below|menos de|no m[áa]s de)\s*\$\s?(\d+(?:\.\d+)?)/i,
    ) ??
    text.match(/\$\s?(\d+(?:\.\d+)?)[^\d$]{0,15}?(?:fee|fees|शुल्क|comisi[óo]n)/i) ??
    text.match(/(?:fee|fees|शुल्क|comisi[óo]n|comisiones)[^\d$]{0,20}\$\s?(\d+(?:\.\d+)?)/i);

  // "at least ₹80,000", stated in the DESTINATION currency.
  const symEsc = corridor.symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const explicitMin = text.match(
    new RegExp(
      `(?:at least|minimum|कम से कम|al menos)[^\\d]{0,15}(?:${symEsc}|${corridor.currency})?\\s?([\\d][\\d,]*)`,
      "i",
    ),
  );
  // Bare-symbol fallback only when the destination symbol is unambiguous — for
  // MXN/COP the symbol is also "$", so a USD send amount would be misread as
  // a recipient target.
  const ambiguousSymbol = corridor.symbol === "$";
  const minM =
    explicitMin ??
    (ambiguousSymbol
      ? text.match(new RegExp(`${corridor.currency}\\s?([\\d][\\d,]*)`, "i"))
      : text.match(new RegExp(`(?:${symEsc}|${corridor.currency})\\s?([\\d][\\d,]*)`, "i")));

  const maxDeliveryDays = daysUntilDeadline(text);

  const payoutMethod: RemittanceConstraints["payoutMethod"] = /cash pickup|pick ?up|नक़द|efectivo/i.test(
    text,
  )
    ? "cash_pickup"
    : /wallet|upi|mobile money|m-?pesa|वॉलेट|billetera/i.test(text)
      ? "mobile_wallet"
      : /bank|account|खाता|cuenta/i.test(text)
        ? "bank_deposit"
        : "any";

  const constraints = RemittanceConstraintsSchema.parse({
    amountUsd,
    destinationCountry: corridor.country,
    destinationCurrency: corridor.currency,
    maxFeeUsd: feeM ? parseFloat(feeM[1]) : null,
    maxDeliveryDays,
    minRecipientAmount: minM ? parseFloat(minM[1].replace(/,/g, "")) : null,
    payoutMethod,
    note: null,
  });

  const bits: string[] = [];
  const L = pick({
    en: {
      send: `Sending $${constraints.amountUsd.toLocaleString()} to ${constraints.destinationCountry}`,
      min: `they must receive at least ${corridor.symbol}${constraints.minRecipientAmount?.toLocaleString()}`,
      fee: `fees under $${constraints.maxFeeUsd}`,
      days: (d: number) => (d === 0 ? "arriving today" : `arriving within ${d} day${d === 1 ? "" : "s"}`),
    },
    hi: {
      send: `$${constraints.amountUsd.toLocaleString()} ${constraints.destinationCountry} भेजना`,
      min: `उन्हें कम से कम ${corridor.symbol}${constraints.minRecipientAmount?.toLocaleString()} मिलने चाहिए`,
      fee: `शुल्क $${constraints.maxFeeUsd} से कम`,
      days: (d: number) => (d === 0 ? "आज पहुँचना" : `${d} दिन में पहुँचना`),
    },
    es: {
      send: `Enviar $${constraints.amountUsd.toLocaleString()} a ${constraints.destinationCountry}`,
      min: `deben recibir al menos ${corridor.symbol}${constraints.minRecipientAmount?.toLocaleString()}`,
      fee: `comisiones menores a $${constraints.maxFeeUsd}`,
      days: (d: number) => (d === 0 ? "que llegue hoy" : `que llegue en ${d} día${d === 1 ? "" : "s"}`),
    },
  }, locale);

  bits.push(L.send);
  if (constraints.minRecipientAmount) bits.push(L.min);
  if (constraints.maxFeeUsd !== null) bits.push(L.fee);
  if (constraints.maxDeliveryDays !== null) bits.push(L.days(constraints.maxDeliveryDays));

  return { constraints, interpretation: `${bits.join(", ")}.`, engine: "local" };
}

export async function parseRemittanceRequest(
  text: string,
  profile: FinancialProfile,
  locale: Locale,
): Promise<ParsedConstraints> {
  if (featherlessEnabled()) {
    try {
      const today = new Date();
      const out = await structured<{
        amountUsd: number | null;
        destinationCountry: string | null;
        maxFeeUsd: number | null;
        maxDeliveryDays: number | null;
        minRecipientAmount: number | null;
        payoutMethod: RemittanceConstraints["payoutMethod"];
        interpretation: string;
      }>({
        system: `You convert a person's plain-language money-transfer request into structured constraints.

- amountUsd is what they SEND, in USD. minRecipientAmount is what the recipient must RECEIVE, in the destination currency. These are different — do not confuse them.
- If they name a weekday or "tomorrow", convert to maxDeliveryDays counting from today. "Instantly"/"today" is 0.
- Use null for anything they didn't specify. Do not invent constraints.
- destinationCountry must be one of the supported corridors, or null.
- "interpretation" is one sentence in ${languageName(locale)} restating exactly what you extracted, so they can check it.`,
        prompt: `Today is ${today.toISOString().slice(0, 10)} (${today.toLocaleDateString("en-US", { weekday: "long" })}).
Known defaults from their profile: sends about $${profile.remittance.monthlyAmountUsd ?? "unknown"} per month to ${profile.remittance.destinationCountry ?? "unknown"}.
Supported corridors: ${CORRIDORS.map((c) => `${c.country} (${c.currency})`).join(", ")}.

Their request:
"""
${text.slice(0, 1000)}
"""`,
        jsonSchema: CONSTRAINTS_SCHEMA as unknown as Record<string, unknown>,
        maxTokens: 2000,
        parse: (v) =>
          v as {
            amountUsd: number | null;
            destinationCountry: string | null;
            maxFeeUsd: number | null;
            maxDeliveryDays: number | null;
            minRecipientAmount: number | null;
            payoutMethod: RemittanceConstraints["payoutMethod"];
            interpretation: string;
          },
      });

      const corridor =
        findCorridor(out.destinationCountry ?? profile.remittance.destinationCountry ?? "") ??
        CORRIDORS[0];
      const amount = out.amountUsd ?? profile.remittance.monthlyAmountUsd ?? 500;

      return {
        constraints: RemittanceConstraintsSchema.parse({
          amountUsd: amount,
          destinationCountry: corridor.country,
          destinationCurrency: corridor.currency,
          maxFeeUsd: out.maxFeeUsd,
          maxDeliveryDays: out.maxDeliveryDays,
          minRecipientAmount: out.minRecipientAmount,
          payoutMethod: out.payoutMethod ?? "any",
          note: null,
        }),
        interpretation: out.interpretation,
        engine: "featherless",
      };
    } catch (err) {
      if (!(err instanceof LLMUnavailable)) console.warn("[remittance parse] falling back:", err);
    }
  }
  return parseConstraintsLocally(text, profile, locale);
}

/* ------------------------------------------------------------------ *
 * Explain the tradeoff
 * ------------------------------------------------------------------ */

export async function explainComparison(
  comparison: RemittanceComparison,
  locale: Locale,
): Promise<{ text: string; engine: "featherless" | "local" }> {
  const corridor = findCorridor(comparison.constraints.destinationCountry);
  const symbol = corridor?.symbol ?? "";
  const fmt = (n: number) => `${symbol}${Math.round(n).toLocaleString()}`;
  const best = comparison.best ?? comparison.quotes[0];
  const cheap = comparison.cheapestFee;

  if (!best) {
    return {
      text: pick({
        en: "No provider in the comparison meets all of your constraints. Try relaxing the fee limit or the deadline.",
        hi: "तुलना में कोई भी प्रदाता आपकी सभी शर्तें पूरी नहीं करता। शुल्क सीमा या समय-सीमा थोड़ी ढीली करके देखें।",
        es: "Ningún proveedor cumple todas tus condiciones. Prueba relajar el límite de comisión o la fecha.",
      }, locale),
      engine: "local",
    };
  }

  if (featherlessEnabled()) {
    try {
      const out = await structured<{ explanation: string }>({
        system: `You explain a money-transfer comparison to someone who sends money to family abroad.

- Lead with which option puts the most money in the recipient's hands and how much that is.
- Then explain the tradeoff in ONE sentence: the option with the lowest advertised fee usually loses on the exchange rate. Use the actual numbers given.
- If a faster option costs a specific amount more, say what that speed costs.
- If some options failed the person's constraints, say briefly which and why.
- 3–5 sentences total. Warm and plain. Write in ${languageName(locale)}, keeping English financial terms (exchange rate, mid-market, fee) as-is.
- State clearly that these are current bank-transfer estimates collected by Wise, not guaranteed checkout quotes. Wise generally refreshes third-party provider data roughly hourly.
- If tax is not itemized, do not call it zero; say Wise did not itemize tax in the comparison response.
- Use only the numbers provided. Do not compute new ones or add facts.`,
        prompt: JSON.stringify(
          {
            sending: comparison.constraints.amountUsd,
            currency: comparison.constraints.destinationCurrency,
            symbol,
            midMarketRate: comparison.midMarketRate,
            midMarketRateSource: comparison.rateSource,
            constraints: comparison.constraints,
            options: comparison.quotes.map((q) => ({
              provider: q.providerName,
              fee: q.feeUsd,
              tax: q.taxAmountUsd,
              feeDisclosure: q.feeDisclosure,
              markupPct: q.fxMarkupPct,
              recipientReceives: Math.round(q.recipientAmount),
              delivery: q.deliveryLabel,
              meetsConstraints: q.meetsConstraints,
              failures: q.constraintFailures,
            })),
            bestForRecipient: best.providerName,
            lowestAdvertisedFee: cheap?.providerName,
            extraFromBest: comparison.deltaVsCheapestFee,
          },
          null,
          2,
        ),
        jsonSchema: {
          type: "object",
          additionalProperties: false,
          required: ["explanation"],
          properties: { explanation: { type: "string" } },
        },
        maxTokens: 2000,
        parse: (v) => v as { explanation: string },
      });
      return { text: out.explanation, engine: "featherless" };
    } catch (err) {
      if (!(err instanceof LLMUnavailable)) console.warn("[remittance explain] falling back:", err);
    }
  }

  const differsOnFee = cheap && cheap.providerId !== best.providerId;
  const text = pick({
    en: `${best.providerName} delivers the most: ${fmt(best.recipientAmount)} on a $${comparison.constraints.amountUsd.toLocaleString()} transfer, with a $${best.feeUsd.toFixed(2)} fee, arriving ${best.deliveryLabel}.${
      differsOnFee
        ? ` ${cheap.providerName} advertises a $${cheap.feeUsd.toFixed(2)} fee, which looks cheaper — but its exchange rate sits ${cheap.fxMarkupPct}% below mid-market, so your family would get ${fmt(cheap.recipientAmount)}, about ${fmt(Math.abs(comparison.deltaVsCheapestFee))} less.`
        : ""
    } The fee is the number providers advertise; the exchange rate markup is the one that usually decides how much actually arrives. These are current bank-transfer estimates collected by Wise, not guaranteed checkout quotes, and taxes are not itemized in this comparison.`,
    hi: `${best.providerName} सबसे ज़्यादा पहुँचाता है: $${comparison.constraints.amountUsd.toLocaleString()} भेजने पर ${fmt(best.recipientAmount)}, शुल्क $${best.feeUsd.toFixed(2)}, और ${best.deliveryLabel} में पहुँचता है।${
      differsOnFee
        ? ` ${cheap.providerName} का शुल्क $${cheap.feeUsd.toFixed(2)} है जो सस्ता दिखता है — पर उसकी exchange rate mid-market से ${cheap.fxMarkupPct}% नीचे है, इसलिए आपके परिवार को ${fmt(cheap.recipientAmount)} मिलेंगे, लगभग ${fmt(Math.abs(comparison.deltaVsCheapestFee))} कम।`
        : ""
    } शुल्क वह संख्या है जो प्रदाता दिखाते हैं; असल में कितना पहुँचेगा, यह आम तौर पर exchange rate markup तय करता है। ये Wise द्वारा एकत्र किए गए मौजूदा bank-transfer estimates हैं, checkout की गारंटी नहीं, और इस तुलना में tax अलग से नहीं दिया गया है।`,
    es: `${best.providerName} entrega más: ${fmt(best.recipientAmount)} sobre una transferencia de $${comparison.constraints.amountUsd.toLocaleString()}, con comisión de $${best.feeUsd.toFixed(2)}, y llega ${best.deliveryLabel}.${
      differsOnFee
        ? ` ${cheap.providerName} anuncia una comisión de $${cheap.feeUsd.toFixed(2)}, que parece más barata — pero su tipo de cambio está ${cheap.fxMarkupPct}% por debajo del mid-market, así que tu familia recibiría ${fmt(cheap.recipientAmount)}, unos ${fmt(Math.abs(comparison.deltaVsCheapestFee))} menos.`
        : ""
    } La comisión es el número que anuncian; el margen del tipo de cambio suele decidir cuánto llega de verdad. Son estimaciones actuales de transferencias bancarias recopiladas por Wise, no cotizaciones garantizadas, y esta comparación no desglosa los impuestos.`,
  }, locale);

  return { text, engine: "local" };
}
