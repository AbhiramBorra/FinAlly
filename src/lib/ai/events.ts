import { languageName } from "@/lib/i18n/locales";
import { pick, type Localized } from "@/lib/types";
import { randomUUID } from "node:crypto";
import type { FinancialProfile, LifeEvent, Locale } from "@/lib/types";
import { LLMUnavailable, featherlessEnabled, structured } from "./client";
import {
  diffProfiles,
  getPath,
  isWritablePath,
  mergeProfile,
  profileForPrompt,
  setPath,
} from "@/lib/profile";
import { findCorridor } from "@/lib/remittance/corridors";


export type EventDetection = {
  profile: FinancialProfile;
  events: LifeEvent[];
  engine: "featherless" | "local";
};

/* ------------------------------------------------------------------ *
 * Local detection — pattern matched, then diffed against the profile
 * ------------------------------------------------------------------ */

/**
 * A life event is detected from two independent signals inside one clause: the
 * SUBJECT that changed (an SSN, a bank account, a job) and a TRIGGER verb that
 * says it was acquired. They are matched separately rather than as one ordered
 * regex because word order differs by language — English fronts the verb
 * ("I got my SSN"), Hindi puts it last ("मुझे मेरा SSN मिल गया"). Note also
 * that JavaScript's \b is ASCII-only, so Devanagari alternatives never use it.
 */
type Pattern = {
  type: string;
  title: Localized<string>;
  subject: RegExp;
  trigger: RegExp;
  apply: (p: FinancialProfile, clause: string) => FinancialProfile;
  implications: Localized<string[]>;
};

/**
 * Verbs meaning "I now have this", across the three languages.
 * Accented Spanish forms sit outside the \b group for the same reason as the
 * Devanagari ones: \b is ASCII-only, so `\brecibí\b` never matches.
 */
const ACQUIRED =
  /(\b(?:got|received|have now|now have|just got|finally got|approved for|obtained|aprobaron|obtuve)\b|recib[íi]|ya tengo|tengo ahora|me dieron|मिल गया|मिल गयी|मिला|मिली|प्राप्त)/i;
const OPENED =
  /(\b(?:opened|set up|started|just opened|he abierto)\b|abr[íi]|ya tengo|खोल|खुल|शुरू)/i;
const GOT_OR_OPENED = new RegExp(`${ACQUIRED.source}|${OPENED.source}`, "i");

/**
 * A question is not a life event. "What is a secured credit card?" mentions a
 * card and must never be recorded as the user having acquired one.
 */
const INTERROGATIVE =
  /(\?|¿|^\s*(?:what|how|why|when|where|which|should|can|could|would|do|does|did|is|are|explain|tell me)\b|^\s*क्या|कैसे|क्यों|चाहिए|^\s*(?:qu[ée]|c[óo]mo|cu[áa]ndo|puedo|deber[íi]a)\b|por qu[ée])/i;

const PATTERNS: Pattern[] = [
  {
    type: "received_ssn",
    title: { en: "You received your SSN", hi: "आपको आपका SSN मिल गया", es: "Recibiste tu SSN" },
    subject: /(\b(?:ssn|social security(?:\s+number)?|seguro social)\b|सोशल\s*सिक्योरिटी)/i,
    trigger: ACQUIRED,
    apply: (p) => setPath(p, "identification.hasSSN", true),
    implications: {
      en: [
        "Financial institutions commonly ask customers to update their records after an identification change — requirements vary by institution.",
        "More account and card options typically become available.",
        "Your credit-building steps can move up the plan.",
      ],
      hi: [
        "पहचान बदलने के बाद वित्तीय संस्थान आम तौर पर रिकॉर्ड अपडेट करने को कहते हैं — आवश्यकताएँ संस्थान के अनुसार बदलती हैं।",
        "आम तौर पर ज़्यादा खाता और कार्ड विकल्प उपलब्ध हो जाते हैं।",
        "credit बनाने के क़दम योजना में ऊपर आ सकते हैं।",
      ],
      es: [
        "Las instituciones financieras suelen pedir actualizar los registros tras un cambio de identificación — los requisitos varían.",
        "Normalmente se abren más opciones de cuentas y tarjetas.",
        "Los pasos para construir crédito pueden subir en el plan.",
      ],
    },
  },
  {
    type: "received_itin",
    title: { en: "You received an ITIN", hi: "आपको ITIN मिल गया", es: "Recibiste un ITIN" },
    subject: /\bitin\b/i,
    trigger: ACQUIRED,
    apply: (p) => setPath(p, "identification.hasITIN", true),
    implications: {
      en: ["Some institutions accept an ITIN for account opening — acceptance varies by institution."],
      hi: ["कुछ संस्थान खाता खोलने के लिए ITIN स्वीकार करते हैं — यह संस्थान पर निर्भर करता है।"],
      es: ["Algunas instituciones aceptan un ITIN para abrir cuenta — la aceptación varía."],
    },
  },
  {
    type: "opened_bank_account",
    title: { en: "You opened a bank account", hi: "आपने बैंक खाता खोला", es: "Abriste una cuenta bancaria" },
    subject:
      /(\b(?:bank account|checking(?:\s+account)?|savings(?:\s+account)?)\b|cuenta (?:bancaria|de banco|de cheques|de ahorros)|बैंक\s*(?:खाता|अकाउंट)|checking\s*खाता|खाता)/i,
    trigger: GOT_OR_OPENED,
    apply: (p) => setPath(p, "banking.hasUSBankAccount", true),
    implications: {
      en: [
        "Direct deposit becomes possible, which often waives the monthly account fee.",
        "Transfers home are usually cheaper from a bank account than from cash.",
        "Your deposits are insured if the institution is FDIC- or NCUA-insured.",
      ],
      hi: [
        "Direct deposit संभव हो जाता है, जिससे अक्सर मासिक शुल्क माफ़ हो जाता है।",
        "नक़द के मुक़ाबले बैंक खाते से घर पैसा भेजना आम तौर पर सस्ता होता है।",
        "अगर संस्थान FDIC या NCUA से बीमित है तो आपकी जमा राशि सुरक्षित है।",
      ],
      es: [
        "El depósito directo se vuelve posible, lo que suele eliminar la comisión mensual.",
        "Enviar dinero a casa suele ser más barato desde una cuenta que en efectivo.",
        "Tus depósitos están asegurados si la institución tiene seguro de la FDIC o NCUA.",
      ],
    },
  },
  {
    type: "started_job",
    title: { en: "You started a new job", hi: "आपने नई नौकरी शुरू की", es: "Empezaste un trabajo nuevo" },
    subject: /(\b(?:job|work|position|employment|trabajo|empleo)\b|नौकरी|काम)/i,
    trigger:
      /(\b(?:started|new|got|began|empec[ée]|nuevo|consegu[íi])\b|शुरू|मिल गयी|मिली|नई)/i,
    apply: (p) => setPath(p, "employment.status", "employed"),
    implications: {
      en: [
        "Setting up direct deposit is usually the first thing to do with a new employer.",
        "Steady income changes which credit-building steps are realistic.",
      ],
      hi: [
        "नए नियोक्ता के साथ पहला काम आम तौर पर direct deposit शुरू करना होता है।",
        "नियमित आय से तय होता है कि credit बनाने के कौन से क़दम व्यावहारिक हैं।",
      ],
      es: [
        "Activar el depósito directo suele ser lo primero con un empleador nuevo.",
        "Un ingreso estable cambia qué pasos para construir crédito son realistas.",
      ],
    },
  },
  {
    type: "got_credit_card",
    title: {
      en: "You got your first credit card",
      hi: "आपको पहला क्रेडिट कार्ड मिला",
      es: "Obtuviste tu primera tarjeta de crédito",
    },
    subject:
      /(\b(?:credit card|secured card)\b|tarjeta (?:de crédito|asegurada)|क्रेडिट\s*कार्ड)/i,
    trigger: GOT_OR_OPENED,
    apply: (p) =>
      setPath(setPath(p, "credit.hasCreditCard", true), "credit.hasUSCreditHistory", true),
    implications: {
      en: [
        "Credit utilization now matters — keeping the balance well under the limit is one of the biggest factors.",
        "Paying the full statement balance each month generally avoids interest.",
      ],
      hi: [
        "अब credit utilization मायने रखता है — बकाया को सीमा से काफ़ी नीचे रखना सबसे बड़े कारकों में से है।",
        "हर महीने पूरा statement balance चुकाने से आम तौर पर ब्याज नहीं लगता।",
      ],
      es: [
        "Ahora importa el credit utilization — mantener el saldo muy por debajo del límite es uno de los mayores factores.",
        "Pagar el saldo completo del estado de cuenta cada mes normalmente evita intereses.",
      ],
    },
  },
  {
    type: "direct_deposit",
    title: {
      en: "Direct deposit is set up",
      hi: "Direct deposit चालू हो गया",
      es: "Activaste el depósito directo",
    },
    subject: /(\bdirect deposit\b|dep[óo]sito directo|डायरेक्ट\s*डिपॉजिट)/i,
    trigger: /(\b(?:set up|started|now|activ[ée]|ya)\b|चालू|शुरू|हो गया)/i,
    apply: (p) => setPath(p, "employment.hasDirectDeposit", true),
    implications: {
      en: ["Check whether this waives your monthly account fee — many institutions do."],
      hi: ["देखें कि क्या इससे आपका मासिक शुल्क माफ़ होता है — कई संस्थान करते हैं।"],
      es: ["Verifica si esto elimina tu comisión mensual — muchas instituciones lo hacen."],
    },
  },
  {
    type: "moved",
    title: { en: "You moved", hi: "आप स्थानांतरित हुए", es: "Te mudaste" },
    subject:
      /(\b(?:moved to|relocated to|now live in|now living in|ahora vivo en)\b|me mud[ée] a)\s+[A-Za-z]/i,
    trigger: /(?:)/,
    apply: (p, clause) => {
      const m = clause.match(
        /(?:moved to|relocated to|now live in|now living in|me mud[ée] a|ahora vivo en)\s+([A-Za-z][A-Za-z ]{2,30})/i,
      );
      return m?.[1] ? setPath(p, "housing.stateOrCity", m[1].trim()) : p;
    },
    implications: {
      en: ["Update your address with your bank and card issuers so statements and cards reach you."],
      hi: ["अपने बैंक और कार्ड जारीकर्ताओं में पता अपडेट करें ताकि statement और कार्ड आप तक पहुँचें।"],
      es: ["Actualiza tu dirección con tu banco y emisores para que lleguen estados de cuenta y tarjetas."],
    },
  },
];

/** Clause-level scan keeps "I got my SSN but no bank account yet" from firing both. */
const splitClauses = (text: string): string[] =>
  text
    .split(/[।.;!?\n]+|\s+(?:and|और|y)\s+/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 2);

/** Judged per clause so "I got my SSN. What is APR?" still records the event. */
const isQuestion = (clause: string) => INTERROGATIVE.test(clause);

const REMIT_AMOUNT =
  /\b(?:sending|send|now sending|भेज रहा|भेज रही|env[íi]o|mandando)\b[^.]{0,30}?\$?\s?([\d][\d,]*)/i;

export function detectEventsLocally(
  message: string,
  profile: FinancialProfile,
  locale: Locale,
): EventDetection {
  const text = message.replace(/\s+/g, " ");
  const clauses = splitClauses(text);
  let next = profile;
  const events: LifeEvent[] = [];

  for (const pattern of PATTERNS) {
    const clause = clauses.find(
      (c) => !isQuestion(c) && pattern.subject.test(c) && pattern.trigger.test(c),
    );
    if (!clause) continue;
    const before = next;
    next = pattern.apply(next, clause);
    const changes = diffProfiles(before, next, locale);
    if (changes.length === 0) continue;
    events.push({
      id: randomUUID(),
      type: pattern.type,
      title: pick(pattern.title, locale),
      description: clause,
      detectedChanges: changes,
      implications: pick(pattern.implications, locale),
      confidence: 0.85,
      detectedAt: new Date().toISOString(),
    });
  }

  // Remittance amount change is numeric rather than categorical.
  const amount = text.match(REMIT_AMOUNT);
  if (amount) {
    const value = parseFloat(amount[1].replace(/,/g, ""));
    if (Number.isFinite(value) && value >= 50 && value !== profile.remittance.monthlyAmountUsd) {
      const before = next;
      next = setPath(setPath(next, "remittance.monthlyAmountUsd", value), "remittance.sendsMoneyHome", true);
      const changes = diffProfiles(before, next, locale);
      if (changes.length)
        events.push({
          id: randomUUID(),
          type: "remittance_changed",
          title: pick({
            en: "The amount you send home changed",
            hi: "आपकी भेजी जाने वाली राशि बदली",
            es: "Cambió el monto que envías a casa",
          }, locale),
          description: amount[0].trim(),
          detectedChanges: changes,
          implications: pick({
            en: ["A different amount can change which provider gives your family the most — worth re-comparing."],
            hi: ["राशि बदलने पर कौन सा प्रदाता सबसे ज़्यादा देता है, यह बदल सकता है — फिर से तुलना करें।"],
            es: ["Un monto distinto puede cambiar qué proveedor entrega más — conviene volver a comparar."],
          }, locale),
          confidence: 0.8,
          detectedAt: new Date().toISOString(),
        });
    }
  }

  return { profile: next, events, engine: "local" };
}

/* ------------------------------------------------------------------ *
 * Featherless Qwen path
 * ------------------------------------------------------------------ */

const EVENTS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["events"],
  properties: {
    events: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "title", "description", "updates", "implications", "confidence"],
        properties: {
          type: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          updates: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["path", "value"],
              properties: {
                path: { type: "string" },
                value: {
                  anyOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }, { type: "null" }],
                },
              },
            },
          },
          implications: { type: "array", items: { type: "string" } },
          confidence: { type: "number" },
        },
      },
    },
  },
} as const;

export async function detectEvents(
  message: string,
  profile: FinancialProfile,
  locale: Locale,
): Promise<EventDetection> {
  if (featherlessEnabled()) {
    try {
      const out = await structured<{
        events: Array<{
          type: string;
          title: string;
          description: string;
          updates: Array<{ path: string; value: string | number | boolean | null }>;
          implications: string[];
          confidence: number;
        }>;
      }>({
        system: `You detect financial life events in what a newcomer to the U.S. tells their financial companion, and translate them into structured profile updates.

An event is something that CHANGES their financial situation: receiving an SSN or ITIN, opening or closing an account, starting or losing a job, getting a card, setting up direct deposit, moving, or a change in how much they send home.

Rules:
- If nothing changed, return an empty events array. Do not manufacture events from small talk or from questions.
- "updates" may only use these paths: ${JSON.stringify([
          "countryOfOrigin",
          "arrivalDate",
          "identification.hasSSN",
          "identification.hasITIN",
          "identification.hasPassport",
          "employment.status",
          "employment.occupation",
          "employment.monthlyIncomeUsd",
          "employment.hasDirectDeposit",
          "banking.hasUSBankAccount",
          "credit.hasUSCreditHistory",
          "credit.hasCreditCard",
          "credit.hasSecuredCard",
          "remittance.sendsMoneyHome",
          "remittance.destinationCountry",
          "remittance.monthlyAmountUsd",
          "housing.stateOrCity",
        ])}
- employment.status must be one of: employed, self_employed, student, seeking, not_working.
- Only set a value the person actually reported. Do not infer income from a job title.
- "implications" are what the person may want to review, in ${languageName(locale)}, 1–3 short items. Where institutions differ, say requirements vary by institution. NEVER claim that a specific institution requires a specific action, and never make legal or immigration claims.
- "title" and "implications" in ${languageName(locale)}; keep English financial terms as-is.
- confidence 0–1: how sure you are this is a real reported change.`,
        prompt: `Their current recorded state:
${profileForPrompt(profile)}

What they just said:
"""
${message.slice(0, 2000)}
"""`,
        jsonSchema: EVENTS_SCHEMA as unknown as Record<string, unknown>,
        maxTokens: 3000,
        parse: (v) =>
          v as {
            events: Array<{
              type: string;
              title: string;
              description: string;
              updates: Array<{ path: string; value: string | number | boolean | null }>;
              implications: string[];
              confidence: number;
            }>;
          },
      });

      let next = profile;
      const events: LifeEvent[] = [];
      for (const e of out.events) {
        if ((e.confidence ?? 0) < 0.5) continue;
        const before = next;
        for (const u of e.updates ?? []) {
          if (!isWritablePath(u.path)) continue;
          if (u.value === null) continue;
          if (getPath(next, u.path) === u.value) continue;
          next = setPath(next, u.path, u.value);
        }
        const changes = diffProfiles(before, next, locale);
        if (changes.length === 0) continue;
        events.push({
          id: randomUUID(),
          type: e.type || "update",
          title: e.title,
          description: e.description,
          detectedChanges: changes,
          implications: (e.implications ?? []).slice(0, 3),
          confidence: Math.min(1, Math.max(0, e.confidence ?? 0.7)),
          detectedAt: new Date().toISOString(),
        });
      }
      return { profile: next, events, engine: "featherless" };
    } catch (err) {
      if (!(err instanceof LLMUnavailable)) console.warn("[events] falling back to local:", err);
    }
  }
  return detectEventsLocally(message, profile, locale);
}

/** Normalise a country to a supported corridor when the user names one. */
export function normaliseRemittanceCountry(profile: FinancialProfile): FinancialProfile {
  const c = findCorridor(profile.remittance.destinationCountry);
  if (!c || c.country === profile.remittance.destinationCountry) return profile;
  return mergeProfile(profile, { remittance: { destinationCountry: c.country } } as Partial<FinancialProfile>);
}
