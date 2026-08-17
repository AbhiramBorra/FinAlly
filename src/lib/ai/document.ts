import { languageName } from "@/lib/i18n/locales";
import { pick, type Localized } from "@/lib/types";
import type { FinancialProfile, Locale, Source } from "@/lib/types";
import { LLMUnavailable, featherlessEnabled, structured } from "./client";
import { retrieveHybrid, toSource } from "@/lib/rag";


export type DocumentAnalysis = {
  documentType: string;
  confidence: number;
  whatItIs: string;
  whatItMayBeUsedFor: string[];
  situationRelevance: string[];
  relevantToYou: string[];
  /** Non-sensitive fields only. Numbers are never extracted. */
  nonSensitiveFields: Array<{ label: string; value: string }>;
  caution: string;
  sources: Source[];
  engine: "featherless" | "local";
};

export type AnalyzedDocument = DocumentAnalysis & {
  fileName: string;
  fileType: string;
  mimeType: string;
  size: number;
  redactionHits: number;
};

export type DocumentRelationship = {
  kind: "related" | "mixed" | "unrelated";
  summary: string;
  connections: Array<{
    documentNames: string[];
    explanation: string;
  }>;
};

/** Strip anything that looks like a sensitive identifier before it reaches the model or the DB. */
export function redactSensitive(text: string): { redacted: string; hits: number } {
  let hits = 0;
  const bump = () => {
    hits++;
    return "[redacted]";
  };
  const redacted = text
    // SSN-like
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, bump)
    // ITIN-like (9xx-xx-xxxx already covered) and long digit runs (account/card)
    .replace(/\b(?:\d[ -]?){13,19}\b/g, bump)
    .replace(/\b\d{9,12}\b/g, bump)
    // Explicitly labelled numbers
    .replace(
      /((?:ssn|social security|itin|account|acct|routing|card|cvv|pin)\s*(?:number|no\.?|#)?\s*[:=]?\s*)([A-Z0-9-]{4,})/gi,
      (_m, p1) => `${p1}${bump()}`,
    );
  return { redacted, hits };
}

const DOC_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "documentType",
    "confidence",
    "whatItIs",
    "whatItMayBeUsedFor",
    "relevantToYou",
    "nonSensitiveFields",
  ],
  properties: {
    documentType: { type: "string" },
    confidence: { type: "number" },
    whatItIs: { type: "string" },
    whatItMayBeUsedFor: { type: "array", items: { type: "string" } },
    relevantToYou: { type: "array", items: { type: "string" } },
    nonSensitiveFields: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "value"],
        properties: { label: { type: "string" }, value: { type: "string" } },
      },
    },
  },
} as const;

const CAUTION: Localized<string> = {
  en: "This describes what the document appears to be. It is not a legal or immigration determination, and it does not confirm that any institution will accept it — requirements vary by institution. Check the official source.",
  hi: "यह बताता है कि दस्तावेज़ क्या लगता है। यह क़ानूनी या इमिग्रेशन निर्णय नहीं है, और यह पुष्टि नहीं करता कि कोई संस्थान इसे स्वीकार करेगा — आवश्यकताएँ संस्थान के अनुसार बदलती हैं। आधिकारिक स्रोत देखें।",
  es: "Esto describe qué parece ser el documento. No es una determinación legal ni migratoria, y no confirma que alguna institución lo acepte — los requisitos varían. Consulta la fuente oficial.",
};

/* ------------------------------------------------------------------ *
 * Offline classification
 * ------------------------------------------------------------------ */

type LocalPattern = {
  type: string;
  re: RegExp;
  whatItIs: Localized<string>;
  uses: Localized<string[]>;
  query: string;
};

const LOCAL_PATTERNS: LocalPattern[] = [
  {
    type: "Employment Authorization Document",
    re: /employment authorization|\bEAD\b|form i-?766/i,
    whatItIs: {
      en: "This appears to be an Employment Authorization Document — a card issued by USCIS that shows a person is authorised to work in the United States for a period.",
      hi: "यह Employment Authorization Document लगता है — USCIS द्वारा जारी एक कार्ड जो दिखाता है कि व्यक्ति एक अवधि के लिए अमेरिका में काम करने के लिए अधिकृत है।",
      es: "Esto parece ser un Employment Authorization Document — una tarjeta emitida por USCIS que muestra que la persona está autorizada a trabajar en EE. UU. por un período.",
    },
    uses: {
      en: ["Identity and employment-authorisation verification with an employer (Form I-9)", "Sometimes accepted as identification by financial institutions — acceptance varies"],
      hi: ["नियोक्ता के साथ पहचान और कार्य-प्राधिकरण सत्यापन (Form I-9)", "कभी-कभी वित्तीय संस्थान इसे पहचान के रूप में स्वीकार करते हैं — यह संस्थान पर निर्भर है"],
      es: ["Verificación de identidad y autorización de empleo ante un empleador (Formulario I-9)", "A veces se acepta como identificación en instituciones financieras — la aceptación varía"],
    },
    query: "employment authorization document identity verification I-9",
  },
  {
    type: "Social Security card",
    re: /social security administration|social security card|\bSSA\b/i,
    whatItIs: {
      en: "This appears to relate to a Social Security number or card, issued by the Social Security Administration.",
      hi: "यह Social Security number या कार्ड से संबंधित लगता है, जो Social Security Administration द्वारा जारी होता है।",
      es: "Esto parece relacionarse con un número o tarjeta de Seguro Social, emitido por la Social Security Administration.",
    },
    uses: {
      en: ["Wage reporting by an employer", "Commonly requested by financial institutions, though not always required to open an account"],
      hi: ["नियोक्ता द्वारा वेतन रिपोर्टिंग", "वित्तीय संस्थान अक्सर माँगते हैं, हालाँकि खाता खोलने के लिए हमेशा ज़रूरी नहीं"],
      es: ["Reporte de salarios por parte del empleador", "Lo suelen pedir las instituciones financieras, aunque no siempre es obligatorio para abrir cuenta"],
    },
    query: "social security number card SSA financial institution identification",
  },
  {
    type: "Bank statement",
    re: /statement period|beginning balance|ending balance|available balance|bank statement/i,
    whatItIs: {
      en: "This appears to be a bank account statement — a periodic summary of deposits, withdrawals and fees on an account.",
      hi: "यह बैंक खाता statement लगता है — खाते में जमा, निकासी और शुल्क का आवधिक सारांश।",
      es: "Esto parece ser un estado de cuenta bancario — un resumen periódico de depósitos, retiros y comisiones.",
    },
    uses: {
      en: ["Proof of income or residence in some applications", "Reviewing the fees you are actually paying each month"],
      hi: ["कुछ आवेदनों में आय या निवास का प्रमाण", "यह देखना कि आप हर महीने असल में कौन से शुल्क दे रहे हैं"],
      es: ["Comprobante de ingresos o domicilio en algunos trámites", "Revisar qué comisiones estás pagando cada mes"],
    },
    query: "bank account fees monthly maintenance overdraft statement",
  },
  {
    type: "Pay stub",
    re: /pay period|gross pay|net pay|year[- ]to[- ]date|withholding|payroll/i,
    whatItIs: {
      en: "This appears to be a pay stub — the record an employer provides showing gross pay, deductions and net pay for a pay period.",
      hi: "यह pay stub लगता है — नियोक्ता द्वारा दिया गया रिकॉर्ड जो एक वेतन अवधि की कुल आय, कटौतियाँ और शुद्ध वेतन दिखाता है।",
      es: "Esto parece ser un talón de pago — el registro del empleador con el pago bruto, deducciones y pago neto de un período.",
    },
    uses: {
      en: ["Proof of income", "Confirming whether your pay arrives by direct deposit"],
      hi: ["आय का प्रमाण", "यह पुष्टि करना कि वेतन direct deposit से आ रहा है या नहीं"],
      es: ["Comprobante de ingresos", "Confirmar si tu pago llega por depósito directo"],
    },
    query: "direct deposit ACH pay wages bank account",
  },
  {
    type: "Credit card offer or agreement",
    re: /annual percentage rate|\bAPR\b|credit limit|cardmember agreement|minimum payment/i,
    whatItIs: {
      en: "This appears to be a credit card offer or agreement — the terms that would apply to a card, including the APR and any fees.",
      hi: "यह क्रेडिट कार्ड ऑफ़र या समझौता लगता है — वे शर्तें जो कार्ड पर लागू होंगी, जिनमें APR और शुल्क शामिल हैं।",
      es: "Esto parece ser una oferta o contrato de tarjeta de crédito — los términos que aplicarían, incluyendo el APR y las comisiones.",
    },
    uses: {
      en: ["Comparing the cost of carrying a balance (APR)", "Checking whether a deposit is required (secured cards)"],
      hi: ["बकाया रखने की लागत (APR) की तुलना", "यह जाँचना कि जमा ज़रूरी है या नहीं (secured cards)"],
      es: ["Comparar el costo de mantener un saldo (APR)", "Ver si se requiere un depósito (tarjetas aseguradas)"],
    },
    query: "credit card APR secured card deposit credit limit",
  },
  {
    type: "Money transfer receipt",
    re: /transfer amount|exchange rate|recipient will receive|remittance|transfer fee/i,
    whatItIs: {
      en: "This appears to be a money-transfer disclosure or receipt — it should show the fee, the exchange rate applied, and the amount the recipient receives.",
      hi: "यह money-transfer प्रकटीकरण या रसीद लगती है — इसमें शुल्क, लागू विनिमय दर, और प्राप्तकर्ता को मिलने वाली राशि होनी चाहिए।",
      es: "Esto parece ser una divulgación o recibo de transferencia — debería mostrar la comisión, el tipo de cambio aplicado y el monto que recibe el destinatario.",
    },
    uses: {
      en: ["Comparing what you actually paid against other providers", "Checking the exchange rate markup, not just the fee"],
      hi: ["आपने असल में क्या दिया, इसकी दूसरे प्रदाताओं से तुलना", "सिर्फ़ शुल्क नहीं, exchange rate markup भी जाँचना"],
      es: ["Comparar lo que realmente pagaste con otros proveedores", "Revisar el margen del tipo de cambio, no solo la comisión"],
    },
    query: "remittance transfer fee exchange rate recipient receives disclosure",
  },
];

function analyzeLocally(text: string, locale: Locale): DocumentAnalysis {
  const match = LOCAL_PATTERNS.find((p) => p.re.test(text));
  const query = match?.query ?? text.slice(0, 200);
  const { results: hits } = retrieveHybrid({ text: query, locale, limit: 2 });
  const sources = hits
    .map((h) => toSource(h.source.id, h.snippet))
    .filter((s): s is NonNullable<typeof s> => s !== null);

  if (!match) {
    return {
      documentType: pick({
        en: "Unrecognised document",
        hi: "अज्ञात दस्तावेज़",
        es: "Documento no reconocido",
      }, locale),
      confidence: 0.2,
      whatItIs: pick({
        en: "I couldn't confidently tell what this document is. Rather than guess, here is the closest general guidance I have.",
        hi: "मैं भरोसे से नहीं बता सका कि यह दस्तावेज़ क्या है। अनुमान लगाने के बजाय, यह सबसे क़रीबी सामान्य मार्गदर्शन है।",
        es: "No pude determinar con confianza qué es este documento. En lugar de adivinar, esta es la orientación general más cercana.",
      }, locale),
      whatItMayBeUsedFor: [],
      situationRelevance: [],
      relevantToYou: hits.map((h) => h.snippet),
      nonSensitiveFields: [],
      caution: pick(CAUTION, locale),
      sources,
      engine: "local",
    };
  }

  return {
    documentType: match.type,
    confidence: 0.7,
    whatItIs: pick(match.whatItIs, locale),
    whatItMayBeUsedFor: pick(match.uses, locale),
    situationRelevance: [],
    relevantToYou: hits.map((h) => h.snippet),
    nonSensitiveFields: [],
    caution: pick(CAUTION, locale),
    sources,
    engine: "local",
  };
}

function situationRelevance(
  documentType: string,
  profile: FinancialProfile | undefined,
  locale: Locale,
): string[] {
  if (!profile) {
    return [
      pick(
        {
          en: "This document may affect the financial tasks listed below; add or update your situation for a more personal explanation.",
          hi: "यह दस्तावेज़ नीचे दिए गए वित्तीय कामों को प्रभावित कर सकता है; अधिक व्यक्तिगत व्याख्या के लिए अपनी स्थिति जोड़ें या अपडेट करें।",
          es: "Este documento puede afectar las tareas financieras indicadas abajo; agrega o actualiza tu situación para obtener una explicación más personal.",
        },
        locale,
      ),
    ];
  }

  const lower = documentType.toLowerCase();
  if (lower.includes("social security")) {
    if (profile.identification.hasSSN === false) {
      return [
        pick(
          {
            en: "Your saved situation says you do not have an SSN yet. If this document is yours, update that detail because it may change your payroll, banking, and credit steps.",
            hi: "आपकी सहेजी गई स्थिति कहती है कि आपके पास अभी SSN नहीं है। यदि यह दस्तावेज़ आपका है, तो यह विवरण अपडेट करें क्योंकि इससे payroll, banking और credit के अगले कदम बदल सकते हैं।",
            es: "Tu situación guardada indica que aún no tienes SSN. Si este documento es tuyo, actualiza ese dato porque puede cambiar tus pasos de nómina, banca y crédito.",
          },
          locale,
        ),
      ];
    }
    return [
      pick(
        {
          en: "This supports the identity and wage-reporting parts of your U.S. financial setup. Keep the number private and share it only when a trusted institution genuinely requires it.",
          hi: "यह आपके अमेरिकी वित्तीय सेटअप में पहचान और wage reporting से संबंधित है। नंबर को निजी रखें और केवल तभी साझा करें जब किसी भरोसेमंद संस्था को वास्तव में इसकी आवश्यकता हो।",
          es: "Esto se relaciona con la identidad y el reporte de salarios en tu configuración financiera de EE. UU. Mantén el número privado y compártelo solo cuando una institución confiable realmente lo requiera.",
        },
        locale,
      ),
    ];
  }

  if (lower.includes("employment authorization")) {
    const employmentContext =
      profile.employment.status === "seeking"
        ? "job search"
        : profile.employment.status === "employed"
          ? "current employment"
          : "employment setup";
    return [
      pick(
        {
          en: `This relates to your ${employmentContext} and may be used in employer identity and work-authorization verification. It does not by itself determine any financial eligibility.`,
          hi: "यह आपके employment setup से संबंधित है और नियोक्ता की पहचान तथा work-authorization verification में उपयोग हो सकता है। यह अपने आप किसी वित्तीय पात्रता का निर्णय नहीं करता।",
          es: "Esto se relaciona con tu situación laboral y puede usarse en la verificación de identidad y autorización de trabajo del empleador. Por sí solo no determina ninguna elegibilidad financiera.",
        },
        locale,
      ),
    ];
  }

  if (lower.includes("bank statement")) {
    if (profile.banking.hasUSBankAccount === false) {
      return [
        pick(
          {
            en: "Your saved situation says you do not have a U.S. bank account. If this is a current U.S. statement, update that detail so your roadmap reflects the account and its fees.",
            hi: "आपकी सहेजी गई स्थिति कहती है कि आपके पास अमेरिकी बैंक खाता नहीं है। यदि यह मौजूदा U.S. statement है, तो अपना विवरण अपडेट करें ताकि roadmap खाते और उसके शुल्क को दिखाए।",
            es: "Tu situación guardada indica que no tienes una cuenta bancaria en EE. UU. Si este es un estado de cuenta actual, actualiza ese dato para que tu hoja de ruta refleje la cuenta y sus comisiones.",
          },
          locale,
        ),
      ];
    }
    return [
      pick(
        {
          en: "This is directly relevant to your banking setup: use it to review monthly fees, deposits, and whether your cash flow matches the plan in your dashboard.",
          hi: "यह आपके banking setup से सीधे संबंधित है: इससे monthly fees, deposits और dashboard plan के अनुसार cash flow की समीक्षा करें।",
          es: "Esto se relaciona directamente con tu banca: úsalo para revisar comisiones mensuales, depósitos y si tu flujo de dinero coincide con el plan del panel.",
        },
        locale,
      ),
    ];
  }

  if (lower.includes("pay stub")) {
    const directDeposit =
      profile.employment.hasDirectDeposit === false
        ? " Your profile says direct deposit is not set up, so the payment method shown here may identify a useful next step."
        : "";
    return [
      pick(
        {
          en: `This connects to your employment and income plan. It can help you check gross pay, deductions, net pay, and proof-of-income needs.${directDeposit}`,
          hi: "यह आपकी employment और income plan से जुड़ा है। इससे gross pay, deductions, net pay और proof-of-income की ज़रूरतें जाँची जा सकती हैं।",
          es: "Esto se conecta con tu empleo y plan de ingresos. Puede ayudarte a revisar el pago bruto, las deducciones, el pago neto y las necesidades de comprobante de ingresos.",
        },
        locale,
      ),
    ];
  }

  if (lower.includes("credit card")) {
    const creditContext =
      profile.credit.hasUSCreditHistory === false
        ? "Because your profile says you do not yet have U.S. credit history, compare any deposit, annual fee, and APR carefully before applying."
        : "Compare its APR and fees with the credit-building steps already in your roadmap.";
    return [
      pick(
        {
          en: creditContext,
          hi: "यह आपके credit-building roadmap से संबंधित है। आवेदन से पहले APR, annual fee और किसी भी required deposit की सावधानी से तुलना करें।",
          es: "Esto se relaciona con tu hoja de ruta para crear crédito. Antes de solicitar, compara con cuidado el APR, la comisión anual y cualquier depósito requerido.",
        },
        locale,
      ),
    ];
  }

  if (lower.includes("money transfer")) {
    const destination = profile.remittance.destinationCountry;
    return [
      pick(
        {
          en: destination
            ? `This connects to your plan to send money to ${destination}. Compare the total fee, exchange-rate markup, and final amount received with the Remittance Optimizer.`
            : "This connects to remittance planning. Compare the total fee, exchange-rate markup, and final amount received with the Remittance Optimizer.",
          hi: "यह आपकी remittance planning से जुड़ा है। कुल शुल्क, exchange-rate markup और प्राप्त होने वाली अंतिम राशि की Remittance Optimizer से तुलना करें।",
          es: "Esto se conecta con tu planificación de remesas. Compara la comisión total, el margen del tipo de cambio y el monto final recibido con el Optimizador de remesas.",
        },
        locale,
      ),
    ];
  }

  return [
    pick(
      {
        en: "I could not confidently connect this document to a specific detail in your saved situation. Its likely purpose and any relevant official guidance are explained below.",
        hi: "मैं इस दस्तावेज़ को आपकी सहेजी गई स्थिति के किसी खास विवरण से भरोसे के साथ नहीं जोड़ सका। इसका संभावित उद्देश्य और संबंधित आधिकारिक मार्गदर्शन नीचे बताया गया है।",
        es: "No pude conectar este documento con confianza a un dato específico de tu situación guardada. Su posible propósito y la orientación oficial relevante se explican abajo.",
      },
      locale,
    ),
  ];
}

/* ------------------------------------------------------------------ *
 * Public entry point
 * ------------------------------------------------------------------ */

export async function analyzeDocument(
  rawText: string,
  locale: Locale,
  profile?: FinancialProfile,
): Promise<DocumentAnalysis & { redactionHits: number }> {
  const { redacted, hits: redactionHits } = redactSensitive(rawText);

  if (featherlessEnabled()) {
    try {
      const { results: rag } = retrieveHybrid({
        text: redacted.slice(0, 400),
        locale,
        limit: 3,
        personalise: false,
      });
      const out = await structured<{
        documentType: string;
        confidence: number;
        whatItIs: string;
        whatItMayBeUsedFor: string[];
        relevantToYou: string[];
        nonSensitiveFields: Array<{ label: string; value: string }>;
      }>({
        system: `You help a newcomer to the U.S. understand a financial or identity document they received. You describe; you never adjudicate.

ABSOLUTE RULES
- You may say what a document APPEARS to be and what it is GENERALLY used for. You may NOT say whether someone qualifies for anything, whether an institution will accept it, or anything about immigration status or eligibility. Requirements vary by institution — say so.
- Never state a fact about U.S. rules that is not supported by the retrieved passages provided to you. If the passages don't cover it, keep it general and say so.
- Never extract, repeat, reconstruct or guess any sensitive identifier: SSN, ITIN, account, routing, card, CVV, PIN, or case numbers. Some are already replaced with [redacted]; do not attempt to infer them. "nonSensitiveFields" may contain only things like document title, issuing agency, document category, or a validity period — never a number that identifies a person or an account.
- If you cannot tell what the document is, say so and set a low confidence. Never invent a document type.

Write documentType in English; write whatItIs, whatItMayBeUsedFor and relevantToYou in ${languageName(locale)}, keeping official document names and English financial terms as-is. Keep each item to one short sentence. confidence is 0–1.`,
        prompt: `Retrieved official guidance passages (the only U.S.-rules facts you may rely on):
${JSON.stringify(
  rag.map((h) => ({ publisher: h.source.publisher, title: h.source.title, passage: h.snippet })),
  null,
  2,
)}

Document text (sensitive values already redacted):
"""
${redacted.slice(0, 6000)}
"""`,
        jsonSchema: DOC_SCHEMA as unknown as Record<string, unknown>,
        maxTokens: 3000,
        parse: (v) =>
          v as {
            documentType: string;
            confidence: number;
            whatItIs: string;
            whatItMayBeUsedFor: string[];
            relevantToYou: string[];
            nonSensitiveFields: Array<{ label: string; value: string }>;
          },
      });

      return {
        documentType: out.documentType,
        confidence: Math.min(1, Math.max(0, out.confidence ?? 0.5)),
        whatItIs: out.whatItIs,
        whatItMayBeUsedFor: (out.whatItMayBeUsedFor ?? []).slice(0, 4),
        situationRelevance: situationRelevance(out.documentType, profile, locale),
        relevantToYou: (out.relevantToYou ?? []).slice(0, 4),
        nonSensitiveFields: (out.nonSensitiveFields ?? [])
          .filter((f) => !/\d{4,}/.test(f.value))
          .slice(0, 6),
        caution: pick(CAUTION, locale),
        sources: rag
          .map((h) => toSource(h.source.id, h.snippet))
          .filter((s): s is NonNullable<typeof s> => s !== null),
        engine: "featherless",
        redactionHits,
      };
    } catch (err) {
      if (!(err instanceof LLMUnavailable)) console.warn("[document] falling back to local:", err);
    }
  }

  const local = analyzeLocally(redacted, locale);
  return {
    ...local,
    situationRelevance: situationRelevance(local.documentType, profile, locale),
    redactionHits,
  };
}

type DocumentInput = {
  fileName: string;
  fileType: string;
  mimeType: string;
  size: number;
  text: string;
};

type DocumentCategory = "identity" | "income" | "banking" | "credit" | "remittance";

function documentCategory(documentType: string): DocumentCategory | null {
  const lower = documentType.toLowerCase();
  if (lower.includes("employment authorization") || lower.includes("social security")) {
    return "identity";
  }
  if (lower.includes("pay stub")) return "income";
  if (lower.includes("bank statement")) return "banking";
  if (lower.includes("credit card")) return "credit";
  if (lower.includes("money transfer")) return "remittance";
  return null;
}

const CONNECTION_COPY: Record<string, Localized<string>> = {
  "banking:income": {
    en: "The pay record shows earnings and deductions, while the bank statement can show whether that pay arrived and how it moved through the account.",
    hi: "Pay record आय और deductions दिखाता है, जबकि bank statement यह दिखा सकता है कि वह pay खाते में आया या नहीं और फिर कैसे उपयोग हुआ।",
    es: "El registro de pago muestra ingresos y deducciones, mientras que el estado bancario puede mostrar si ese pago llegó y cómo se movió en la cuenta.",
  },
  "identity:income": {
    en: "The identity or work-authorization document and the pay record relate to different parts of employment onboarding and wage reporting.",
    hi: "Identity या work-authorization document और pay record रोजगार onboarding तथा wage reporting के अलग-अलग हिस्सों से संबंधित हैं।",
    es: "El documento de identidad o autorización de trabajo y el registro de pago se relacionan con distintas partes de la incorporación laboral y el reporte de salarios.",
  },
  "banking:credit": {
    en: "The bank statement shows current cash flow, while the credit document shows borrowing terms; together they can help you judge whether fees and payments fit your budget.",
    hi: "Bank statement मौजूदा cash flow दिखाता है और credit document उधार की शर्तें; साथ में ये जाँचने में मदद करते हैं कि fees और payments आपके budget में फिट होते हैं या नहीं।",
    es: "El estado bancario muestra el flujo de efectivo actual y el documento de crédito muestra las condiciones del préstamo; juntos ayudan a evaluar si las comisiones y pagos caben en tu presupuesto.",
  },
  "credit:income": {
    en: "The pay record provides income context for evaluating the costs and payment obligations shown in the credit document.",
    hi: "Pay record, credit document में दिखाई गई लागत और payment obligations का मूल्यांकन करने के लिए income context देता है।",
    es: "El registro de pago aporta contexto de ingresos para evaluar los costos y obligaciones de pago del documento de crédito.",
  },
  "banking:remittance": {
    en: "The transfer receipt records the remittance cost and payout, while the bank statement may show the related account withdrawal or fee.",
    hi: "Transfer receipt remittance की लागत और payout दर्ज करता है, जबकि bank statement उससे जुड़ी account withdrawal या fee दिखा सकता है।",
    es: "El recibo de transferencia registra el costo y el pago de la remesa, mientras que el estado bancario puede mostrar el retiro o comisión relacionados.",
  },
  "banking:identity": {
    en: "The identity document may support account verification, while the bank statement records the activity and fees on the resulting account. Acceptance rules still vary by institution.",
    hi: "Identity document account verification में मदद कर सकता है, जबकि bank statement खाते की activity और fees दर्ज करता है। स्वीकार्यता के नियम संस्था के अनुसार बदलते हैं।",
    es: "El documento de identidad puede apoyar la verificación de la cuenta y el estado bancario registra su actividad y comisiones. Las reglas de aceptación varían según la institución.",
  },
};

function relationshipBetween(
  first: AnalyzedDocument,
  second: AnalyzedDocument,
  locale: Locale,
): string | null {
  const firstCategory = documentCategory(first.documentType);
  const secondCategory = documentCategory(second.documentType);
  if (!firstCategory || !secondCategory) return null;

  if (firstCategory === secondCategory) {
    return pick(
      {
        en: `Both documents relate to ${firstCategory}. Review their dates and terms together to see whether they cover different periods, accounts, offers, or stages of the same task.`,
        hi: `दोनों दस्तावेज़ ${firstCategory} से संबंधित हैं। उनकी dates और terms को साथ देखकर जाँचें कि क्या वे अलग periods, accounts, offers या उसी काम के अलग stages को कवर करते हैं।`,
        es: `Ambos documentos se relacionan con ${firstCategory}. Revisa juntos sus fechas y términos para ver si cubren distintos períodos, cuentas, ofertas o etapas de la misma tarea.`,
      },
      locale,
    );
  }

  const key = [firstCategory, secondCategory].sort().join(":");
  const copy = CONNECTION_COPY[key];
  return copy ? pick(copy, locale) : null;
}

function analyzeRelationships(
  documents: AnalyzedDocument[],
  locale: Locale,
): DocumentRelationship | null {
  if (documents.length < 2) return null;

  const connections: DocumentRelationship["connections"] = [];
  const adjacency = documents.map(() => new Set<number>());
  for (let first = 0; first < documents.length; first++) {
    for (let second = first + 1; second < documents.length; second++) {
      const explanation = relationshipBetween(documents[first], documents[second], locale);
      if (!explanation) continue;
      adjacency[first].add(second);
      adjacency[second].add(first);
      connections.push({
        documentNames: [documents[first].fileName, documents[second].fileName],
        explanation,
      });
    }
  }

  if (connections.length === 0) {
    return {
      kind: "unrelated",
      summary: "",
      connections: [],
    };
  }

  const visited = new Set<number>();
  const stack = [0];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined || visited.has(current)) continue;
    visited.add(current);
    adjacency[current].forEach((neighbor) => stack.push(neighbor));
  }
  const kind: DocumentRelationship["kind"] =
    visited.size === documents.length ? "related" : "mixed";

  return {
    kind,
    summary: pick(
      kind === "related"
        ? {
            en: "These documents connect to the same financial story. Here is how their roles fit together.",
            hi: "ये दस्तावेज़ एक ही financial story से जुड़े हैं। यहाँ बताया गया है कि उनकी भूमिकाएँ कैसे साथ आती हैं।",
            es: "Estos documentos se conectan con la misma historia financiera. Así encajan sus funciones.",
          }
        : {
            en: "Some of these documents connect, while the others appear to serve separate purposes. Only the supported connections are shown.",
            hi: "इनमें से कुछ दस्तावेज़ जुड़े हैं, जबकि बाकी अलग उद्देश्यों के लगते हैं। केवल समर्थित connections दिखाए गए हैं।",
            es: "Algunos documentos están conectados y otros parecen tener propósitos separados. Solo se muestran las conexiones respaldadas.",
          },
      locale,
    ),
    connections: connections.slice(0, 8),
  };
}

export async function analyzeDocumentSet(
  inputs: DocumentInput[],
  locale: Locale,
  profile: FinancialProfile,
): Promise<{
  documents: AnalyzedDocument[];
  relationship: DocumentRelationship | null;
}> {
  const documents = await Promise.all(
    inputs.map(async ({ text, ...file }) => ({
      ...file,
      ...(await analyzeDocument(text, locale, profile)),
    })),
  );

  return {
    documents,
    relationship: analyzeRelationships(documents, locale),
  };
}
