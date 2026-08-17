import { languageName } from "@/lib/i18n/locales";
import { pick, type Localized } from "@/lib/types";
import {
  FollowUpPlanSchema,
  type FinancialProfile,
  type FollowUpPlan,
  type FollowUpQuestion,
  type Locale,
} from "@/lib/types";
import { LLMUnavailable, featherlessEnabled, structured } from "./client";
import { materialUnknowns, profileForPrompt, setPath } from "@/lib/profile";
import { scoreCandidates } from "@/lib/plan/rules";
import { CORRIDORS } from "@/lib/remittance/corridors";

type L10n = Localized<string>;
const S = (en: string, hi: string, es: string): L10n => ({ en, hi, es });

type QuestionTemplate = {
  path: string;
  kind: FollowUpQuestion["kind"];
  question: L10n;
  rationale: L10n;
  options?: Array<{ value: string; label: L10n }>;
  unit?: string;
  /** Candidate values used when measuring information gain. */
  probe: unknown[];
};

const TEMPLATES: QuestionTemplate[] = [
  {
    path: "identification.hasSSN",
    kind: "boolean",
    question: S(
      "Do you have a Social Security number (SSN) yet?",
      "क्या आपके पास अभी Social Security number (SSN) है?",
      "¿Ya tienes un número de Seguro Social (SSN)?",
    ),
    rationale: S(
      "This changes which accounts and cards are realistically open to you right now.",
      "इससे तय होता है कि अभी कौन से खाते और कार्ड आपके लिए व्यावहारिक रूप से उपलब्ध हैं।",
      "Esto cambia qué cuentas y tarjetas están realmente a tu alcance ahora.",
    ),
    probe: [true, false],
  },
  {
    path: "identification.hasITIN",
    kind: "boolean",
    question: S(
      "Do you have an ITIN (a tax identification number from the IRS)?",
      "क्या आपके पास ITIN है (IRS द्वारा जारी टैक्स पहचान संख्या)?",
      "¿Tienes un ITIN (número de identificación fiscal del IRS)?",
    ),
    rationale: S(
      "Some institutions accept an ITIN where an SSN isn't available, so this affects your options.",
      "कुछ संस्थान SSN न होने पर ITIN स्वीकार करते हैं, इसलिए इससे आपके विकल्प बदलते हैं।",
      "Algunas instituciones aceptan un ITIN cuando no hay SSN, así que esto afecta tus opciones.",
    ),
    probe: [true, false],
  },
  {
    path: "banking.hasUSBankAccount",
    kind: "boolean",
    question: S(
      "Do you currently have a U.S. bank account?",
      "क्या इस समय आपके पास अमेरिकी बैंक खाता है?",
      "¿Tienes actualmente una cuenta bancaria en EE. UU.?",
    ),
    rationale: S(
      "Almost everything else — direct deposit, cheaper transfers, credit — builds on this.",
      "बाक़ी लगभग सब कुछ — direct deposit, सस्ते ट्रांसफ़र, credit — इसी पर टिका है।",
      "Casi todo lo demás — depósito directo, transferencias más baratas, crédito — se apoya en esto.",
    ),
    probe: [true, false],
  },
  {
    path: "employment.status",
    kind: "choice",
    question: S(
      "Are you working or studying at the moment?",
      "क्या आप इस समय काम कर रहे हैं या पढ़ाई कर रहे हैं?",
      "¿Actualmente trabajas o estudias?",
    ),
    rationale: S(
      "Steady income changes which credit-building steps are realistic.",
      "नियमित आय से तय होता है कि credit बनाने के कौन से क़दम व्यावहारिक हैं।",
      "Un ingreso estable cambia qué pasos para construir crédito son realistas.",
    ),
    options: [
      { value: "employed", label: S("Working for an employer", "नियोक्ता के लिए काम कर रहा/रही हूँ", "Trabajo para un empleador") },
      { value: "self_employed", label: S("Self-employed", "स्व-रोज़गार", "Trabajo por mi cuenta") },
      { value: "student", label: S("Studying", "पढ़ाई कर रहा/रही हूँ", "Estudio") },
      { value: "seeking", label: S("Looking for work", "काम खोज रहा/रही हूँ", "Busco trabajo") },
    ],
    probe: ["employed", "student", "seeking"],
  },
  {
    path: "credit.hasUSCreditHistory",
    kind: "boolean",
    question: S(
      "Have you borrowed or used a credit card in the U.S. before?",
      "क्या आपने पहले अमेरिका में उधार लिया है या क्रेडिट कार्ड इस्तेमाल किया है?",
      "¿Has pedido prestado o usado una tarjeta de crédito en EE. UU. antes?",
    ),
    rationale: S(
      "Starting from no credit file is different from repairing one, and the steps differ.",
      "शून्य credit फ़ाइल से शुरू करना, उसे सुधारने से अलग है, और क़दम भी अलग हैं।",
      "Empezar sin expediente crediticio es distinto de repararlo, y los pasos cambian.",
    ),
    probe: [true, false],
  },
  {
    path: "remittance.sendsMoneyHome",
    kind: "boolean",
    question: S(
      "Do you send money to family or friends in another country?",
      "क्या आप किसी दूसरे देश में परिवार या दोस्तों को पैसे भेजते हैं?",
      "¿Envías dinero a familiares o amigos en otro país?",
    ),
    rationale: S(
      "If you do, the exchange-rate markup is usually one of your largest recurring costs.",
      "अगर हाँ, तो exchange-rate markup आम तौर पर आपकी सबसे बड़ी नियमित लागतों में से एक है।",
      "Si lo haces, el margen del tipo de cambio suele ser uno de tus mayores costos recurrentes.",
    ),
    probe: [true, false],
  },
  {
    path: "remittance.destinationCountry",
    kind: "choice",
    question: S(
      "Which country do you send money to?",
      "आप किस देश में पैसे भेजते हैं?",
      "¿A qué país envías dinero?",
    ),
    rationale: S(
      "Fees and exchange rates differ a lot by corridor, so I need the destination to compare properly.",
      "शुल्क और विनिमय दरें corridor के अनुसार काफ़ी बदलती हैं, इसलिए सही तुलना के लिए गंतव्य चाहिए।",
      "Las comisiones y los tipos de cambio varían mucho por corredor, así que necesito el destino para comparar bien.",
    ),
    options: CORRIDORS.map((c) => ({
      value: c.country,
      label: S(`${c.flag} ${c.country}`, `${c.flag} ${c.country}`, `${c.flag} ${c.country}`),
    })),
    probe: ["India"],
  },
  {
    path: "remittance.monthlyAmountUsd",
    kind: "number",
    question: S(
      "Roughly how much do you send each month?",
      "आप हर महीने लगभग कितना भेजते हैं?",
      "¿Aproximadamente cuánto envías cada mes?",
    ),
    rationale: S(
      "The amount decides whether a flat fee or a percentage markup costs you more.",
      "राशि से तय होता है कि आपको flat शुल्क महँगा पड़ता है या प्रतिशत markup।",
      "El monto decide si te cuesta más una comisión fija o un margen porcentual.",
    ),
    unit: "USD",
    probe: [500],
  },
  {
    path: "employment.hasDirectDeposit",
    kind: "boolean",
    question: S(
      "Does your pay go straight into your bank account?",
      "क्या आपका वेतन सीधे आपके बैंक खाते में आता है?",
      "¿Tu sueldo entra directamente a tu cuenta bancaria?",
    ),
    rationale: S(
      "Direct deposit often removes your monthly account fee and cheque-cashing costs.",
      "Direct deposit से अक्सर मासिक शुल्क और चेक भुनाने का खर्च ख़त्म हो जाता है।",
      "El depósito directo suele eliminar la comisión mensual y el costo de cambiar cheques.",
    ),
    probe: [true, false],
  },
  {
    path: "arrivalDate",
    kind: "text",
    question: S(
      "Roughly when did you arrive in the U.S.?",
      "आप अमेरिका लगभग कब आए?",
      "¿Aproximadamente cuándo llegaste a EE. UU.?",
    ),
    rationale: S(
      "How long you've been here changes what should come first.",
      "आप कितने समय से यहाँ हैं, इससे तय होता है कि पहले क्या करना चाहिए।",
      "Cuánto tiempo llevas aquí cambia qué debe ir primero.",
    ),
    probe: ["2026-01-01"],
  },
];

const templateFor = (path: string) => TEMPLATES.find((t) => t.path === path) ?? null;

/* ------------------------------------------------------------------ *
 * Information gain: would knowing this actually change the plan?
 * ------------------------------------------------------------------ */

const topIds = (p: FinancialProfile, n = 5) =>
  scoreCandidates(p)
    .slice(0, n)
    .map((c) => c.rule.id);

/**
 * Simulate each possible answer and measure how much the top of the plan
 * moves. A question that cannot change the plan is not worth asking — this is
 * what keeps the agent from running a static questionnaire.
 */
export function informationGain(profile: FinancialProfile, path: string): number {
  const t = templateFor(path);
  if (!t) return 0;
  const baseline = topIds(profile);
  let maxDelta = 0;
  for (const value of t.probe) {
    const probed = setPath(profile, path, value);
    const after = topIds(probed);
    const changed = after.filter((id) => !baseline.includes(id)).length;
    const reordered = after.findIndex((id, i) => baseline[i] !== id);
    const delta = changed * 2 + (reordered === -1 ? 0 : Math.max(0, 5 - reordered));
    maxDelta = Math.max(maxDelta, delta);
  }
  return maxDelta;
}

function buildQuestion(path: string, locale: Locale): FollowUpQuestion | null {
  const t = templateFor(path);
  if (!t) return null;
  return {
    id: path,
    path,
    question: pick(t.question, locale),
    rationale: pick(t.rationale, locale),
    kind: t.kind,
    options: (t.options ?? []).map((o) => ({ value: o.value, label: pick(o.label, locale) })),
    unit: t.unit ?? null,
  };
}

const SKIP_REASON: Record<string, L10n> = {
  low_gain: S(
    "your next steps are the same either way right now",
    "अभी दोनों ही स्थितियों में आपके अगले क़दम वही रहेंगे",
    "tus próximos pasos son los mismos de cualquier forma por ahora",
  ),
  later: S(
    "better asked once earlier steps are done",
    "पहले के क़दम पूरे होने पर यह पूछना बेहतर है",
    "es mejor preguntarlo cuando completes los pasos previos",
  ),
};

export function planFollowUpsLocally(profile: FinancialProfile, locale: Locale): FollowUpPlan {
  const unknowns = materialUnknowns(profile);
  const ranked = unknowns
    .map((path) => ({ path, gain: informationGain(profile, path) }))
    .sort((a, b) => b.gain - a.gain);

  const asked = ranked.filter((r) => r.gain > 0).slice(0, 3);
  const skipped = ranked
    .filter((r) => !asked.some((a) => a.path === r.path))
    .slice(0, 3)
    .map((r) => {
      const t = templateFor(r.path);
      return {
        question: t ? pick(t.question, locale) : r.path,
        reason: pick(r.gain === 0 ? SKIP_REASON.low_gain : SKIP_REASON.later, locale),
      };
    });

  return FollowUpPlanSchema.parse({
    questions: asked
      .map((a) => buildQuestion(a.path, locale))
      .filter((q): q is FollowUpQuestion => q !== null),
    skipped,
  });
}

/* ------------------------------------------------------------------ *
 * Featherless Qwen path: same gain analysis, but Featherless Qwen picks and phrases
 * ------------------------------------------------------------------ */

const FOLLOWUP_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ask", "skip"],
  properties: {
    ask: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["path", "question", "rationale"],
        properties: {
          path: { type: "string" },
          question: { type: "string" },
          rationale: { type: "string" },
        },
      },
    },
    skip: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["path", "reason"],
        properties: { path: { type: "string" }, reason: { type: "string" } },
      },
    },
  },
} as const;


export async function planFollowUps(
  profile: FinancialProfile,
  locale: Locale,
): Promise<{ plan: FollowUpPlan; engine: "featherless" | "local" }> {
  const unknowns = materialUnknowns(profile);
  if (unknowns.length === 0)
    return { plan: FollowUpPlanSchema.parse({ questions: [], skipped: [] }), engine: "local" };

  if (featherlessEnabled()) {
    try {
      const gains = unknowns.map((p) => ({
        path: p,
        informationGain: informationGain(profile, p),
        defaultQuestion: templateFor(p)?.question.en ?? p,
      }));

      const out = await structured<{
        ask: Array<{ path: string; question: string; rationale: string }>;
        skip: Array<{ path: string; reason: string }>;
      }>({
        system: `You decide which follow-up questions a financial guidance agent should ask a newcomer to the U.S.

Ask as FEW questions as possible — at most 3, ideally 2. A question is only worth asking if the answer would change the recommended next steps. "informationGain" is a pre-computed estimate of exactly that; treat 0 as "do not ask".

Never ask for sensitive values: no SSN/ITIN digits, no account or card numbers, no passwords, no immigration case details. Ask only whether someone HAS something.

Write the question and rationale in ${languageName(locale)}, warm and plain, addressed to the person. The rationale must say what the answer would change — one short sentence.

Only use "path" values from the provided list. For anything you choose not to ask, put it in "skip" with a one-line reason in ${languageName(locale)}.`,
        prompt: `What we already know:
${profileForPrompt(profile)}

Unknown fields, with pre-computed information gain:
${JSON.stringify(gains, null, 2)}`,
        jsonSchema: FOLLOWUP_SCHEMA as unknown as Record<string, unknown>,
        parse: (v) => v as { ask: Array<{ path: string; question: string; rationale: string }>; skip: Array<{ path: string; reason: string }> },
        maxTokens: 3000,
      });

      const questions = out.ask
        .slice(0, 3)
        .map((a) => {
          const base = buildQuestion(a.path, locale);
          if (!base) return null;
          return { ...base, question: a.question || base.question, rationale: a.rationale || base.rationale };
        })
        .filter((q): q is FollowUpQuestion => q !== null);

      if (questions.length > 0) {
        return {
          plan: FollowUpPlanSchema.parse({
            questions,
            skipped: out.skip.slice(0, 3).map((s) => ({
              question: (() => { const tpl = templateFor(s.path); return tpl ? pick(tpl.question, locale) : s.path; })(),
              reason: s.reason,
            })),
          }),
          engine: "featherless",
        };
      }
    } catch (err) {
      if (!(err instanceof LLMUnavailable)) console.warn("[followup] falling back to local:", err);
    }
  }

  return { plan: planFollowUpsLocally(profile, locale), engine: "local" };
}
