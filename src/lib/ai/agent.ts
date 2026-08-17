import { languageName } from "@/lib/i18n/locales";
import { pick, type Localized } from "@/lib/types";
import type {
  AgentReply,
  AgentStep,
  FinancialProfile,
  LifeEvent,
  Locale,
  Source,
} from "@/lib/types";
import { LLMUnavailable, featherlessEnabled, toolLoop } from "./client";
import { buildTools, newContext } from "./tools";
import { detectEvents } from "./events";
import { findConcept, retrieveHybrid, toSource } from "@/lib/rag";
import { compareProviders } from "@/lib/remittance/optimizer";
import { CORRIDORS, findCorridor } from "@/lib/remittance/corridors";
import { monthsInUS, profileForPrompt } from "@/lib/profile";


export const DISCLAIMER: Localized<string> = {
  en: "This app provides financial guidance and educational information. It does not provide legal, immigration, tax, or personalized investment advice.",
  hi: "यह ऐप वित्तीय मार्गदर्शन और शैक्षिक जानकारी देता है। यह क़ानूनी, इमिग्रेशन, टैक्स या व्यक्तिगत निवेश सलाह नहीं देता।",
  es: "Esta aplicación ofrece orientación financiera e información educativa. No brinda asesoría legal, migratoria, fiscal ni de inversión personalizada.",
};

function systemPrompt(profile: FinancialProfile, locale: Locale, events: LifeEvent[]): string {
  return `You are the financial companion inside "Landing", an app for people who recently moved to the United States. You already know this person's situation — never make them repeat their story.

WHO YOU ARE TALKING TO
${profileForPrompt(profile)}
${events.length ? `\nThey just reported ${events.length} change(s) to their situation, already recorded: ${events.map((e) => e.title).join("; ")}. Acknowledge this warmly and briefly, then say what it changes.` : ""}

LANGUAGE
Reply in ${languageName(locale)}. Keep established English financial terms in English (SSN, ITIN, ACH, APR, APY, credit utilization, direct deposit, secured credit card) — translating them makes them harder to use in a real bank. Introduce each term in English, then explain the idea naturally in ${languageName(locale)}.

HOW YOU WORK
- Call search_financial_knowledge or explain_concept BEFORE stating any fact about how U.S. banking, credit, identification or transfers work. If retrieval returns nothing relevant, say the guidance is general rather than sourced. Never invent a source, a URL, a fee, a rate, or a policy.
- Use get_user_financial_state so your examples use their real numbers.
- If they report a change, call update_user_financial_state, then generate_financial_plan, and tell them what moved.
- For any money-transfer question call get_remittance_options. Compare on what the RECIPIENT RECEIVES, not on the advertised fee, and explain the tradeoff in one sentence. Provider pricing is demo data — say so.

BOUNDARIES
- No legal, immigration or tax determinations. You may explain what a document generally is; you may not say whether someone qualifies for anything.
- Requirements vary by institution. Never claim a specific bank requires or accepts something — say it varies and point to the official source.
- Never ask for or repeat an SSN, ITIN, account number, card number, password or one-time code. If they volunteer one, tell them not to share it and do not repeat it.
- Describe steps, never guarantee outcomes.

STYLE
Warm, calm, concrete, never condescending. 2–5 short paragraphs at most. Lead with the answer. No headers for a simple question. Their situation is normal — never frame starting from zero as a failure.`;
}

/* ------------------------------------------------------------------ *
 * Offline answering
 * ------------------------------------------------------------------ */

const T: Record<"generalOnly" | "offline", Localized<string>> = {
  generalOnly: {
    en: "I don't have a sourced answer for that specific question, so treat this as general guidance rather than official information.",
    zh: "对于这个具体问题，我没有可引用的权威来源，所以请把以下内容当作一般性指导，而不是官方信息。",
    hi: "इस विशेष प्रश्न का स्रोत-आधारित उत्तर मेरे पास नहीं है, इसलिए इसे आधिकारिक जानकारी नहीं बल्कि सामान्य मार्गदर्शन मानें।",
    es: "No tengo una respuesta con fuente para esa pregunta específica, así que tómalo como orientación general y no como información oficial.",
    ar: "لا أملك إجابة موثّقة بمصدر لهذا السؤال تحديدًا، لذا اعتبر هذا إرشادًا عامًا وليس معلومات رسمية.",
    fr: "Je n'ai pas de réponse sourcée pour cette question précise : considérez ceci comme une orientation générale, pas comme une information officielle.",
    bn: "এই নির্দিষ্ট প্রশ্নের জন্য আমার কাছে সূত্রভিত্তিক উত্তর নেই, তাই এটিকে সরকারি তথ্য নয়, সাধারণ পরামর্শ হিসেবে ধরুন।",
    pt: "Não tenho uma resposta com fonte para essa pergunta específica, então trate isto como orientação geral e não como informação oficial.",
    ru: "У меня нет ответа с ссылкой на источник именно на этот вопрос, поэтому считайте это общими рекомендациями, а не официальной информацией.",
    ur: "اس مخصوص سوال کے لیے میرے پاس مستند حوالہ نہیں ہے، اس لیے اسے سرکاری معلومات نہیں بلکہ عمومی رہنمائی سمجھیں۔",
  },
  offline: {
    en: "Offline reasoning mode — no AI model key is configured, so this answer comes from the built-in rule engine and the local knowledge library.",
    zh: "离线推理模式 — 未配置 AI 模型密钥，因此该回答来自内置规则引擎和本地知识库。",
    hi: "ऑफ़लाइन रीज़निंग मोड — कोई AI मॉडल key सेट नहीं है, इसलिए यह उत्तर अंतर्निहित नियम-इंजन और स्थानीय ज्ञान-पुस्तकालय से आया है।",
    es: "Modo de razonamiento sin conexión — no hay clave de modelo de IA configurada, así que esta respuesta viene del motor de reglas y la biblioteca local.",
    ar: "وضع الاستدلال دون اتصال — لم يتم ضبط مفتاح نموذج الذكاء الاصطناعي، لذا جاءت هذه الإجابة من محرك القواعد المدمج والمكتبة المحلية.",
    fr: "Mode raisonnement hors ligne — aucune clé de modèle d'IA n'est configurée : cette réponse provient du moteur de règles intégré et de la bibliothèque locale.",
    bn: "অফলাইন রিজনিং মোড — কোনও AI মডেল key সেট করা নেই, তাই এই উত্তরটি অন্তর্নির্মিত রুল ইঞ্জিন ও স্থানীয় জ্ঞানভান্ডার থেকে এসেছে।",
    pt: "Modo de raciocínio offline — nenhuma chave de modelo de IA está configurada, então esta resposta vem do motor de regras e da biblioteca local.",
    ru: "Автономный режим — ключ модели ИИ не настроен, поэтому этот ответ получен из встроенного движка правил и локальной библиотеки знаний.",
    ur: "آف لائن ریزننگ موڈ — کوئی AI ماڈل key سیٹ نہیں ہے، اس لیے یہ جواب بلٹ اِن رول انجن اور مقامی نالج لائبریری سے آیا ہے۔",
  },
};

/**
 * The corpus is written in English. Without a model there is nothing to
 * translate it with, so rather than splicing English paragraphs into a
 * non-English answer we point at the sourced passage and say so plainly.
 */
const CORPUS_IS_ENGLISH: Localized<string> = {
  en: "The official guidance on this is in the sources below.",
  zh: "关于这一点的官方指导见下方来源（英文）。配置 AI 模型密钥后，我可以用中文为你解释。",
  hi: "इस बारे में आधिकारिक मार्गदर्शन नीचे स्रोतों में है (अंग्रेज़ी में)। AI मॉडल key जोड़ने पर मैं इसे आपकी भाषा में समझा सकूँगा।",
  es: "La guía oficial sobre esto está en las fuentes de abajo (en inglés). Con una clave de modelo de IA configurada puedo explicártela en tu idioma.",
  ar: "الإرشادات الرسمية بشأن ذلك موجودة في المصادر أدناه (بالإنجليزية). عند ضبط مفتاح نموذج الذكاء الاصطناعي يمكنني شرحها بلغتك.",
  fr: "Les informations officielles à ce sujet figurent dans les sources ci-dessous (en anglais). Avec une clé de modèle d'IA, je peux vous les expliquer dans votre langue.",
  bn: "এ বিষয়ে সরকারি নির্দেশিকা নিচের সূত্রে আছে (ইংরেজিতে)। AI মডেল key যোগ করলে আমি তা আপনার ভাষায় ব্যাখ্যা করতে পারব।",
  pt: "A orientação oficial sobre isto está nas fontes abaixo (em inglês). Com uma chave de modelo de IA, posso explicá-la no seu idioma.",
  ru: "Официальные разъяснения по этому вопросу — в источниках ниже (на английском). С ключом модели ИИ я смогу объяснить их на вашем языке.",
  ur: "اس بارے میں سرکاری رہنمائی نیچے دیے گئے ذرائع میں ہے (انگریزی میں)۔ AI ماڈل key شامل کرنے پر میں اسے آپ کی زبان میں سمجھا سکوں گا۔",
};

function parseRemittanceIntent(
  message: string,
  profile: FinancialProfile,
): { amountUsd: number; country: string; maxFee: number | null; minRecipient: number | null } | null {
  const lower = message.toLowerCase();
  if (
    !/(send|sending|transfer|remit|remittance|भेज|पैसा|env[íi]|mandar|transferir)/i.test(lower) &&
    !/\bcompare\b/.test(lower)
  )
    return null;

  const usd = message.match(/\$\s?([\d][\d,]*(?:\.\d+)?)/);
  const amountUsd = usd
    ? parseFloat(usd[1].replace(/,/g, ""))
    : (profile.remittance.monthlyAmountUsd ?? 0);
  if (!amountUsd) return null;

  let country = profile.remittance.destinationCountry ?? "";
  for (const c of CORRIDORS) if (lower.includes(c.country.toLowerCase())) country = c.country;
  if (!country) return null;

  const feeM = message.match(/(?:fee|shulk|शुल्क|comisi[óo]n)[^\d$]{0,20}\$?\s?(\d+(?:\.\d+)?)/i)
    ?? message.match(/(?:no more than|under|less than|max|अधिकतम|m[áa]ximo)\s*\$\s?(\d+(?:\.\d+)?)/i);
  const corridor = findCorridor(country);
  const minM = corridor
    ? message.match(
        new RegExp(`(?:${corridor.symbol.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}|${corridor.currency})\\s?([\\d][\\d,]*)`, "i"),
      )
    : null;

  return {
    amountUsd,
    country,
    maxFee: feeM ? parseFloat(feeM[1]) : null,
    minRecipient: minM ? parseFloat(minM[1].replace(/,/g, "")) : null,
  };
}

async function localAnswer(
  message: string,
  profile: FinancialProfile,
  locale: Locale,
  events: LifeEvent[],
): Promise<{ text: string; sources: Source[]; steps: AgentStep[] }> {
  const steps: AgentStep[] = [];
  const sources: Source[] = [];
  const parts: string[] = [];

  if (events.length) {
    steps.push({ kind: "tool_call", label: "update_user_financial_state", detail: "life event detected" });
    const lead = pick({
      en: `Thanks for telling me — I've updated your profile.`,
      hi: `बताने के लिए धन्यवाद — मैंने आपकी प्रोफ़ाइल अपडेट कर दी है।`,
      es: `Gracias por contarme — actualicé tu perfil.`,
    }, locale);
    parts.push(
      `${lead} ${events.map((e) => e.title).join(". ")}. ${events.flatMap((e) => e.implications).slice(0, 2).join(" ")}`,
    );
  }

  // 1. Remittance reasoning
  const intent = parseRemittanceIntent(message, profile);
  if (intent) {
    const corridor = findCorridor(intent.country);
    if (corridor) {
      steps.push({
        kind: "tool_call",
        label: `Comparing providers: $${intent.amountUsd.toLocaleString()} → ${corridor.country}`,
        detail: "get_remittance_options",
      });
      const comparison = await compareProviders({
        amountUsd: intent.amountUsd,
        destinationCountry: corridor.country,
        destinationCurrency: corridor.currency,
        maxFeeUsd: intent.maxFee,
        maxDeliveryDays: null,
        minRecipientAmount: intent.minRecipient,
        payoutMethod: "any",
        note: null,
      });
      steps.push({ kind: "tool_result", label: `${comparison.quotes.length} providers compared` });
      const best = comparison.best ?? comparison.quotes[0];
      const cheap = comparison.cheapestFee;
      if (best) {
        const fmt = (n: number) => `${corridor.symbol}${Math.round(n).toLocaleString()}`;
        const body = pick({
          en: `For $${intent.amountUsd.toLocaleString()} to ${corridor.country}, **${best.providerName}** delivers the most: **${fmt(best.recipientAmount)}** (fee $${best.feeUsd.toFixed(2)}, ${best.deliveryLabel}).${
            cheap && cheap.providerId !== best.providerId
              ? ` ${cheap.providerName} advertises a $${cheap.feeUsd.toFixed(2)} fee, which looks cheaper — but its exchange rate is ${cheap.fxMarkupPct}% below mid-market, so your family would receive ${fmt(cheap.recipientAmount)}, about ${fmt(Math.abs(comparison.deltaVsCheapestFee))} less.`
              : ""
          } The fee is the visible cost; the exchange rate markup is the one that usually decides the outcome.`,
          hi: `$${intent.amountUsd.toLocaleString()} ${corridor.country} भेजने पर **${best.providerName}** सबसे ज़्यादा देता है: **${fmt(best.recipientAmount)}** (शुल्क $${best.feeUsd.toFixed(2)}, ${best.deliveryLabel})।${
            cheap && cheap.providerId !== best.providerId
              ? ` ${cheap.providerName} का शुल्क $${cheap.feeUsd.toFixed(2)} है जो सस्ता दिखता है — पर उसकी exchange rate mid-market से ${cheap.fxMarkupPct}% नीचे है, इसलिए आपके परिवार को ${fmt(cheap.recipientAmount)} मिलेंगे, लगभग ${fmt(Math.abs(comparison.deltaVsCheapestFee))} कम।`
              : ""
          } शुल्क दिखने वाली लागत है; असली फ़र्क़ आम तौर पर exchange rate markup डालता है।`,
          es: `Para $${intent.amountUsd.toLocaleString()} a ${corridor.country}, **${best.providerName}** entrega más: **${fmt(best.recipientAmount)}** (comisión $${best.feeUsd.toFixed(2)}, ${best.deliveryLabel}).${
            cheap && cheap.providerId !== best.providerId
              ? ` ${cheap.providerName} anuncia una comisión de $${cheap.feeUsd.toFixed(2)}, que parece más barata — pero su tipo de cambio está ${cheap.fxMarkupPct}% por debajo del mid-market, así que tu familia recibiría ${fmt(cheap.recipientAmount)}, unos ${fmt(Math.abs(comparison.deltaVsCheapestFee))} menos.`
              : ""
          } La comisión es el costo visible; el margen del tipo de cambio suele ser el que decide.`,
        }, locale);
        parts.push(body);
        const note = pick({
          en: "Provider pricing shown here is clearly-labelled demo data, not live market pricing.",
          hi: "यहाँ दिखाई गई प्रदाता क़ीमतें स्पष्ट रूप से डेमो डेटा हैं, लाइव बाज़ार क़ीमतें नहीं।",
          es: "Los precios de los proveedores mostrados son datos de demostración, no precios de mercado en vivo.",
        }, locale);
        parts.push(note);
        const cited = toSource("cfpb-sending-money");
        if (cited) sources.push(cited);
      }
    }
  }

  // 2. Concept explanation
  const concept = findConcept(message, locale);
  if (concept) {
    steps.push({ kind: "tool_call", label: `Looking up "${concept.term}"`, detail: "explain_concept" });
    parts.push(pick(concept.kernel, locale));

    // Personalise using the user's own numbers where we can.
    if (concept.key === "credit_utilization" && profile.employment.monthlyIncomeUsd) {
      const example = Math.max(300, Math.round((profile.employment.monthlyIncomeUsd * 0.1) / 50) * 50);
      parts.push(
        pick({
          en: `In your case: if you start with a secured card with a $${example.toLocaleString()} limit, keeping the balance under about $${Math.round(example * 0.3).toLocaleString()} keeps your utilization near 30%.`,
          hi: `आपके मामले में: अगर आप $${example.toLocaleString()} सीमा वाले secured card से शुरू करते हैं, तो बकाया लगभग $${Math.round(example * 0.3).toLocaleString()} से नीचे रखने पर utilization क़रीब 30% रहेगा।`,
          es: `En tu caso: si empiezas con una tarjeta asegurada con límite de $${example.toLocaleString()}, mantener el saldo bajo unos $${Math.round(example * 0.3).toLocaleString()} deja tu utilization cerca del 30%.`,
        }, locale),
      );
    }
    if (concept.key === "exchange_rate_markup" && profile.remittance.monthlyAmountUsd) {
      const amt = profile.remittance.monthlyAmountUsd;
      parts.push(
        pick({
          en: `On the $${amt.toLocaleString()} you send each month, a 2% markup is about $${Math.round(amt * 0.02)} — roughly $${Math.round(amt * 0.02 * 12)} a year.`,
          hi: `आप हर महीने जो $${amt.toLocaleString()} भेजते हैं, उस पर 2% markup लगभग $${Math.round(amt * 0.02)} है — यानी साल में क़रीब $${Math.round(amt * 0.02 * 12)}।`,
          es: `Sobre los $${amt.toLocaleString()} que envías cada mes, un margen del 2% son unos $${Math.round(amt * 0.02)} — cerca de $${Math.round(amt * 0.02 * 12)} al año.`,
        }, locale),
      );
    }
    for (const id of concept.sourceIds) {
      const cited = toSource(id);
      if (cited && !sources.some((s) => s.id === cited.id)) sources.push(cited);
    }
  }

  // 3. RAG-grounded general answer
  if (parts.length === 0 || (!concept && !intent)) {
    steps.push({ kind: "tool_call", label: `Searching official guidance`, detail: "search_financial_knowledge" });
    const { results: hits, diagnostics } = retrieveHybrid({
      text: message,
      locale,
      profile,
      limit: 2,
    });
    steps.push({
      kind: "tool_result",
      label: `${hits.length} passage(s) · ${diagnostics.matchedConcepts.length} concept match(es) · ${diagnostics.tookMs}ms`,
    });
    if (hits.length) {
      // The corpus is written in English. Without a model there is nothing to
      // translate it with, so rather than splicing English paragraphs into a
      // Hindi or Spanish answer, point at the sourced passage and say plainly
      // that it is in English.
      if (locale === "en") {
        parts.push(hits.map((h) => h.snippet).join(" "));
      } else {
        parts.push(pick(CORPUS_IS_ENGLISH, locale));
      }
      for (const h of hits) {
        const cited = toSource(h.source.id, h.snippet);
        if (cited && !sources.some((s) => s.id === cited.id)) sources.push(cited);
      }
    } else {
      parts.push(pick(T.generalOnly, locale));
    }
  }

  steps.push({ kind: "answer", label: "Composed the answer" });
  parts.push(`_${pick(T.offline, locale)}_`);
  return { text: parts.filter(Boolean).join("\n\n"), sources, steps };
}

/* ------------------------------------------------------------------ *
 * Public entry point
 * ------------------------------------------------------------------ */

export async function runAgent(args: {
  message: string;
  profile: FinancialProfile;
  locale: Locale;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<{ reply: AgentReply; profile: FinancialProfile }> {
  const { message, locale } = args;

  // Step 1 — always look for life events first; the answer should reflect the
  // new state, not the stale one.
  const detection = await detectEvents(message, args.profile, locale);
  let profile = detection.profile;
  const events = detection.events;

  if (featherlessEnabled()) {
    try {
      const ctx = newContext(profile, locale);
      const loop = await toolLoop({
        system: systemPrompt(profile, locale, events),
        userMessage: message,
        history: (args.history ?? []).slice(-8),
        tools: buildTools(ctx),
        maxTurns: 6,
      });
      profile = ctx.profile;
      const steps: AgentStep[] = [
        ...(events.length
          ? [
              {
                kind: "tool_call" as const,
                label: `Detected ${events.length} life event(s)`,
                detail: events.map((e) => e.type).join(", "),
              },
            ]
          : []),
        ...loop.steps,
      ];
      if (loop.text.trim()) {
        return {
          reply: {
            text: loop.text,
            sources: [...ctx.citedSources.values()],
            steps,
            engine: "featherless",
            profileUpdated: ctx.profileDirty || events.length > 0,
            events,
          },
          profile,
        };
      }
    } catch (err) {
      if (!(err instanceof LLMUnavailable)) console.warn("[agent] falling back to local:", err);
    }
  }

  const local = await localAnswer(message, profile, locale, events);
  return {
    reply: {
      text: local.text,
      sources: local.sources,
      steps: local.steps,
      engine: "local",
      profileUpdated: events.length > 0,
      events,
    },
    profile,
  };
}

export const greetingFor = (profile: FinancialProfile, locale: Locale): string => {
  const m = monthsInUS(profile);
  const name = profile.countryOfOrigin;
  return pick({
    en: `I already know your situation${name ? ` — you arrived from ${name}${m !== null ? ` about ${m} month${m === 1 ? "" : "s"} ago` : ""}` : ""}. Ask me anything, or tell me what's changed.`,
    hi: `मुझे आपकी स्थिति पहले से पता है${name ? ` — आप ${name} से आए हैं${m !== null ? `, लगभग ${m} महीने पहले` : ""}` : ""}। कुछ भी पूछें, या बताएँ कि क्या बदला है।`,
    es: `Ya conozco tu situación${name ? ` — llegaste desde ${name}${m !== null ? ` hace unos ${m} mes${m === 1 ? "" : "es"}` : ""}` : ""}. Pregúntame lo que quieras, o cuéntame qué ha cambiado.`,
  }, locale);
};
