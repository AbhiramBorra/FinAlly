import {
  ExtractionResultSchema,
  FinancialProfileSchema,
  emptyProfile,
  type ExtractedFact,
  type ExtractionResult,
  type FinancialProfile,
  type Locale,
} from "@/lib/types";
import { LLMUnavailable, featherlessEnabled, structured } from "./client";
import { PATH_EMOJI, getPath, materialUnknowns, mergeProfile } from "@/lib/profile";
import { fieldDisplay, fieldLabel } from "@/lib/i18n/fields";
import { CORRIDORS } from "@/lib/remittance/corridors";

/* ------------------------------------------------------------------ *
 * Structured schema handed to the model
 * ------------------------------------------------------------------ */

const nullable = (type: string, extra: Record<string, unknown> = {}) => ({
  anyOf: [{ type, ...extra }, { type: "null" }],
});

const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "countryOfOrigin",
    "arrivalDate",
    "hasSSN",
    "hasITIN",
    "hasPassport",
    "employmentStatus",
    "occupation",
    "monthlyIncomeUsd",
    "hasUSBankAccount",
    "hasUSCreditHistory",
    "hasCreditCard",
    "sendsMoneyHome",
    "remittanceCountry",
    "remittanceMonthlyUsd",
    "stateOrCity",
    "goals",
  ],
  properties: {
    countryOfOrigin: nullable("string"),
    arrivalDate: nullable("string", {
      description: "ISO date YYYY-MM-DD. Estimate the 1st of the month if only a duration is given.",
    }),
    hasSSN: nullable("boolean"),
    hasITIN: nullable("boolean"),
    hasPassport: nullable("boolean"),
    employmentStatus: {
      type: "string",
      enum: ["employed", "self_employed", "student", "seeking", "not_working", "unknown"],
    },
    occupation: nullable("string"),
    monthlyIncomeUsd: nullable("number"),
    hasUSBankAccount: nullable("boolean"),
    hasUSCreditHistory: nullable("boolean"),
    hasCreditCard: nullable("boolean"),
    sendsMoneyHome: nullable("boolean"),
    remittanceCountry: nullable("string"),
    remittanceMonthlyUsd: nullable("number"),
    stateOrCity: nullable("string"),
    goals: { type: "array", items: { type: "string" } },
  },
} as const;

type RawExtraction = {
  countryOfOrigin: string | null;
  arrivalDate: string | null;
  hasSSN: boolean | null;
  hasITIN: boolean | null;
  hasPassport: boolean | null;
  employmentStatus: FinancialProfile["employment"]["status"];
  occupation: string | null;
  monthlyIncomeUsd: number | null;
  hasUSBankAccount: boolean | null;
  hasUSCreditHistory: boolean | null;
  hasCreditCard: boolean | null;
  sendsMoneyHome: boolean | null;
  remittanceCountry: string | null;
  remittanceMonthlyUsd: number | null;
  stateOrCity: string | null;
  goals: string[];
};

const rawToProfile = (raw: Partial<RawExtraction>, base: FinancialProfile): FinancialProfile =>
  mergeProfile(base, {
    countryOfOrigin: raw.countryOfOrigin ?? null,
    arrivalDate: raw.arrivalDate ?? null,
    identification: {
      hasSSN: raw.hasSSN ?? null,
      hasITIN: raw.hasITIN ?? null,
      hasPassport: raw.hasPassport ?? null,
      workAuthorizationNote: null,
    },
    employment: {
      status: raw.employmentStatus && raw.employmentStatus !== "unknown" ? raw.employmentStatus : "unknown",
      occupation: raw.occupation ?? null,
      monthlyIncomeUsd: raw.monthlyIncomeUsd ?? null,
      hasDirectDeposit: null,
    },
    banking: {
      hasUSBankAccount: raw.hasUSBankAccount ?? null,
      accountTypes: [],
      usesCheckCashing: null,
    },
    credit: {
      hasUSCreditHistory: raw.hasUSCreditHistory ?? null,
      hasCreditCard: raw.hasCreditCard ?? null,
      hasSecuredCard: null,
      knowsCreditBasics: null,
    },
    remittance: {
      sendsMoneyHome: raw.sendsMoneyHome ?? null,
      destinationCountry: raw.remittanceCountry ?? null,
      monthlyAmountUsd: raw.remittanceMonthlyUsd ?? null,
      currentProvider: null,
    },
    housing: { stateOrCity: raw.stateOrCity ?? null, monthlyRentUsd: null },
    goals: raw.goals ?? [],
  } as Partial<FinancialProfile>);

/* ------------------------------------------------------------------ *
 * Fact cards shown back to the user for correction
 * ------------------------------------------------------------------ */

const FACT_PATHS = [
  "countryOfOrigin",
  "arrivalDate",
  "housing.stateOrCity",
  "employment.status",
  "employment.occupation",
  "employment.monthlyIncomeUsd",
  "identification.hasSSN",
  "identification.hasITIN",
  "banking.hasUSBankAccount",
  "credit.hasUSCreditHistory",
  "credit.hasCreditCard",
  "remittance.destinationCountry",
  "remittance.monthlyAmountUsd",
] as const;

export function factsFromProfile(
  profile: FinancialProfile,
  locale: Locale = profile.preferredLanguage,
): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  const countryFlag =
    CORRIDORS.find(
      (c) => c.country.toLowerCase() === (profile.countryOfOrigin ?? "").toLowerCase(),
    )?.flag ?? "🌍";

  for (const path of FACT_PATHS) {
    const value = getPath(profile, path);
    if (value === null || value === undefined || value === "" || value === "unknown") continue;
    // Skip the remittance destination card when the amount card already says it.
    if (path === "remittance.destinationCountry" && profile.remittance.monthlyAmountUsd !== null)
      continue;
    facts.push({
      path,
      label: fieldLabel(path, locale),
      value: value as string | number | boolean | null,
      display: fieldDisplay(path, value, profile, locale),
      emoji: path === "countryOfOrigin" ? countryFlag : (PATH_EMOJI[path] ?? "•"),
      confidence: 0.9,
    });
  }
  return facts;
}

/* ------------------------------------------------------------------ *
 * Offline extraction — deterministic, rule-based
 * ------------------------------------------------------------------ */

/** Negators that appear BEFORE the term (English, Spanish). */
const NEGATION_BEFORE =
  /(\bno\b|\bnot\b|\bdon'?t\b|\bdo not\b|\bwithout\b|\bhaven'?t\b|\bhave not\b|\bdont\b|\bsin\b|\bni\b|todav[íi]a no|a[úu]n no)/i;
/** Hindi negators, in any position within the clause. */
const NEGATION_HI = /(नहीं|नही|न ही|बिना|ना\s)/;

/**
 * Word order and negation scope differ by language.
 *
 * English/Spanish negate immediately before the noun, so proximity is the right
 * rule ("I don't have an SSN"). Hindi is verb-final and negates the whole clause
 * — "मेरे पास SSN नहीं है, न ही बैंक खाता" negates BOTH items with one negator
 * placed after the first. Checking only backwards, or only nearby, silently
 * records the opposite of what the person said.
 */
const nearNegated = (text: string, index: number, matchLength = 0) => {
  // Hindi: scope the negation to the surrounding clause.
  const clauseStart = Math.max(
    text.lastIndexOf("।", index) + 1,
    text.lastIndexOf(".", index) + 1,
    text.lastIndexOf("\n", index) + 1,
    0,
  );
  let clauseEnd = text.length;
  for (const stop of ["।", ".", "\n"]) {
    const at = text.indexOf(stop, index + matchLength);
    if (at !== -1) clauseEnd = Math.min(clauseEnd, at);
  }
  const clause = text.slice(clauseStart, clauseEnd);
  if (NEGATION_HI.test(clause)) return true;

  // English / Spanish: nearest preceding negator wins.
  return NEGATION_BEFORE.test(text.slice(Math.max(0, index - 45), index));
};

const INCOME_CUE =
  /(make|makes|making|earn|earning|salary|income|paid|pay|wage|कमा|वेतन|आय|gano|gana|sueldo|salario|ingreso)/gi;
const REMIT_CUE =
  /(send|sends|sending|remit|remittance|भेज|env[íi]o|env[íi]a|mandar|mando)/gi;
/** Consumes the numeric token itself, so a qualifier must sit right after it. */
const NUM_PREFIX = String.raw`^\$?\s?[\d][\d,]*(?:\.\d+)?\s*(?:k|thousand|हज़ार|mil)?[\s,\-]{0,3}`;
const YEARLY_AFTER = new RegExp(
  NUM_PREFIX + `(per year|a year|/yr|yearly|annually|सालाना|प्रति वर्ष|al año|anual)`,
  "i",
);
const MONTHLY_AFTER = new RegExp(
  NUM_PREFIX + `(a month|per month|monthly|/mo|each month|every month|महीने|मासिक|al mes|mensual)`,
  "i",
);
const YEARLY_BEFORE = /(annual|yearly|सालाना|anual)[^.]{0,20}$/i;

/**
 * A period qualifier attaches to the amount it follows. Reading it from a wide
 * window makes "$84,000 per year … I remit $900 monthly" divide both by 12.
 */
function isYearly(text: string, index: number): boolean {
  const after = text.slice(index);
  if (MONTHLY_AFTER.test(after)) return false;
  if (YEARLY_AFTER.test(after)) return true;
  return YEARLY_BEFORE.test(text.slice(Math.max(0, index - 30), index));
}

/**
 * Distance from an amount to the nearest cue word in either direction.
 * English puts the cue before ("make $5,500"); Hindi is verb-final and puts it
 * after ("$4,000 कमाता हूँ"), so a backward-only search silently drops it.
 */
function distanceToCue(text: string, index: number, cue: RegExp): number {
  let best = Infinity;
  let m: RegExpExecArray | null;

  const before = text.slice(Math.max(0, index - 60), index);
  cue.lastIndex = 0;
  while ((m = cue.exec(before))) best = Math.min(best, before.length - m.index);

  const after = text.slice(index, index + 40);
  cue.lastIndex = 0;
  while ((m = cue.exec(after))) best = Math.min(best, m.index);

  return best;
}

/**
 * Money earned and money sent home are different fields and often appear in the
 * same sentence. Attribute each amount to whichever cue word is *closest before
 * it* — "making $2,800 a month … I send $600 home" must not collapse into one.
 */
function parseMoney(text: string): { income: number | null; remittance: number | null } {
  const re = /\$?\s?([\d][\d,]*(?:\.\d+)?)\s*(k|thousand|हज़ार|mil)?/gi;
  const found: Array<{ amount: number; index: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let amount = parseFloat(m[1].replace(/,/g, ""));
    if (!Number.isFinite(amount)) continue;
    if (m[2]) amount *= 1000;
    if (amount < 100 || amount > 2_000_000) continue;
    found.push({ amount, index: m.index });
  }

  let income: number | null = null;
  let remittance: number | null = null;

  for (const f of found) {
    const monthly = isYearly(text, f.index) ? Math.round(f.amount / 12) : f.amount;
    const dIncome = distanceToCue(text, f.index, INCOME_CUE);
    const dRemit = distanceToCue(text, f.index, REMIT_CUE);

    if (dIncome === Infinity && dRemit === Infinity) continue;
    if (dRemit < dIncome) {
      remittance ??= monthly;
    } else {
      income ??= monthly;
    }
  }

  // A single unattributed figure in a "my situation" narrative reads as income.
  if (income === null && remittance === null && found.length === 1) {
    const only = found[0];
    income = isYearly(text, only.index) ? Math.round(only.amount / 12) : only.amount;
  }

  return { income, remittance };
}

function parseArrival(text: string): string | null {
  const rel = text.match(
    /(\d+|a|one|two|three|four|five|six|seven|eight|nine|ten|एक|दो|तीन|चार|पाँच|छह|un|una|dos|tres|cuatro|cinco|seis)\s*(months?|month|महीने|महीना|meses|mes|years?|साल|वर्ष|años?|año)\s*(ago|पहले|hace|atrás)?/i,
  );
  if (rel) {
    const words: Record<string, number> = {
      a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
      एक: 1, दो: 2, तीन: 3, चार: 4, "पाँच": 5, छह: 6, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
    };
    const n = parseInt(rel[1], 10) || words[rel[1].toLowerCase()] || null;
    if (n) {
      const isYear = /year|साल|वर्ष|año/i.test(rel[2]);
      const d = new Date();
      d.setMonth(d.getMonth() - (isYear ? n * 12 : n));
      d.setDate(1);
      return d.toISOString().slice(0, 10);
    }
  }
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];
  return null;
}

const KNOWN_COUNTRIES = (() => {
  const list = [
    ...CORRIDORS.map((c) => c.country),
    "China", "Pakistan", "Bangladesh", "Ukraine", "Venezuela", "Guatemala", "Honduras",
    "El Salvador", "Peru", "Ecuador", "Ghana", "Ethiopia", "Egypt", "Nepal", "Sri Lanka",
    "Indonesia", "Thailand", "Korea", "Japan", "Poland", "Romania", "Haiti", "Jamaica",
    "Dominican Republic", "Morocco", "Turkey", "Iran", "Iraq", "Afghanistan", "Somalia",
  ];
  return list;
})();

/** Country names as users actually write them, in each supported language. */
const COUNTRY_ALIASES: Record<string, string> = {
  भारत: "India", हिंदुस्तान: "India", मेक्सिको: "Mexico", फिलीपींस: "Philippines",
  नाइजीरिया: "Nigeria", ब्राज़ील: "Brazil", वियतनाम: "Vietnam", कोलंबिया: "Colombia", केन्या: "Kenya",
  méxico: "Mexico", filipinas: "Philippines", brasil: "Brazil", nigeria: "Nigeria",
  kenia: "Kenya", "viet nam": "Vietnam",
};

function parseCountry(text: string): { origin: string | null; destination: string | null } {
  const lower = text.toLowerCase();
  let origin: string | null = null;
  let destination: string | null = null;

  // Native-language names first — "भारत" and "India" must resolve identically.
  for (const [alias, canonical] of Object.entries(COUNTRY_ALIASES)) {
    if (lower.includes(alias.toLowerCase())) {
      origin ??= canonical;
      destination ??= canonical;
    }
  }

  for (const country of KNOWN_COUNTRIES) {
    const idx = lower.indexOf(country.toLowerCase());
    if (idx === -1) continue;
    const before = lower.slice(Math.max(0, idx - 40), idx);
    if (/\b(from|de|से)\s*$/.test(before) || /came from|moved from|आया|आयी|vine de|vengo de/.test(before)) {
      origin ??= country;
    } else if (/\b(to|in|a|en|में|को)\s*$/.test(before) || /send|sending|भेज|env[íi]/.test(before)) {
      destination ??= country;
    } else {
      origin ??= country;
    }
  }
  return { origin, destination: destination ?? origin };
}

function boolFor(text: string, patterns: RegExp): boolean | null {
  const m = patterns.exec(text);
  if (!m) return null;
  return nearNegated(text, m.index, m[0].length) ? false : true;
}

export function extractLocally(input: string, base: FinancialProfile): ExtractionResult {
  const text = input.replace(/\s+/g, " ").trim();
  const { income, remittance } = parseMoney(text);
  const { origin, destination } = parseCountry(text);

  const hasSSN = boolFor(text, /(?:\b(?:ssn|social security(?:\s+number)?|seguro social)\b|सोशल\s*सिक्योरिटी)/i);
  const hasITIN = boolFor(text, /\bitin\b/i);
  const hasPassport = boolFor(text, /(?:\b(?:passport|pasaporte)\b|पासपोर्ट)/i);
  const hasBank = boolFor(
    text,
    /(?:\b(?:bank account|checking account|savings account|cuenta bancaria|cuenta de banco)\b|बैंक\s*(?:खाता|अकाउंट|एकाउंट))/i,
  );
  const hasCredit = boolFor(
    text,
    /(?:\b(?:credit history|credit file|credit score|historial (?:crediticio|de crédito))\b|क्रेडिट\s*(?:हिस्ट्री|इतिहास|स्कोर))/i,
  );
  const hasCard = boolFor(
    text,
    /(?:\b(?:credit card|tarjeta de crédito)\b|क्रेडिट\s*कार्ड)/i,
  );

  const sendsMoney =
    remittance !== null ||
    /\b(send money|sending money|remit|remittance|पैसे भेज|पैसा भेज|env[íi]o dinero|mandar dinero)\b/i.test(text)
      ? true
      : null;

  const employmentStatus: FinancialProfile["employment"]["status"] =
    /\b(student|छात्र|estudiante|studying|पढ़)\b/i.test(text)
      ? "student"
      : /\b(self[- ]employed|freelance|contractor|own business|अपना (?:काम|व्यवसाय)|autónomo|independiente)\b/i.test(text)
        ? "self_employed"
        : /\b(looking for (?:a )?(?:job|work)|unemployed|job hunting|नौकरी (?:ढूंढ|खोज)|buscando (?:trabajo|empleo))\b/i.test(text)
          ? "seeking"
          : /\b(i work|working|employed|my job|engineer|nurse|driver|teacher|developer|cook|cashier|काम करता|काम करती|नौकरी|trabajo|empleado)\b/i.test(text)
            ? "employed"
            : income !== null
              ? "employed"
              : "unknown";

  // Occupation phrasing differs by language: English fronts the verb, Hindi is
  // verb-final ("मैं software engineer हूँ"), Spanish uses "trabajo como".
  const OCCUPATION_PATTERNS = [
    /\b(?:work as|working as|i am|i'm|job as|as)\s+(?:an?\s+)?([a-z][a-z \-/]{2,40}?)(?:\s+(?:making|earning|and|at|in|for|with)\b|[.,;]|$)/i,
    /मैं\s+(?:एक\s+)?([A-Za-z][A-Za-z \-/]{2,40}?)\s*(?:के तौर पर|के रूप में)?\s*(?:हूँ|हूं|का काम)/,
    /\b(?:trabajo como|trabajando como|soy)\s+(?:un[ao]?\s+)?([a-zá-ú][a-zá-ú \-/]{2,40}?)(?:\s+(?:y|con|en|que|gano)\b|[.,;]|$)/i,
  ];
  let occupation: string | null = null;
  for (const pattern of OCCUPATION_PATTERNS) {
    const hit = text.match(pattern);
    if (hit?.[1]) {
      occupation = titleCase(hit[1].trim());
      break;
    }
  }

  const goals: string[] = [];
  if (/\b(credit card|build credit|credit history|क्रेडिट|crédito)\b/i.test(text) && hasCard !== true)
    goals.push("Build U.S. credit history");
  if (hasBank === false) goals.push("Open a U.S. bank account");
  if (sendsMoney) goals.push("Send money home efficiently");
  if (/\b(sav(e|ings)|बचत|ahorr)\b/i.test(text)) goals.push("Build savings");
  if (/\b(hous(e|ing)|apartment|rent|घर|किराया|casa|apartamento|renta)\b/i.test(text))
    goals.push("Housing costs");

  // Only accept a place that is not a country — "from India" must never
  // become a U.S. state.
  const stateMatch = text.match(
    /\b(?:live in|living in|moved to|based in|i'm in|i am in)\s+((?:New York|San Francisco|Los Angeles|New Jersey|North Carolina|South Carolina|New Mexico|Rhode Island|[A-Z][a-z]+(?: [A-Z][a-z]+)?))\b/,
  );
  const stateOrCity =
    stateMatch && !KNOWN_COUNTRIES.some((c) => c.toLowerCase() === stateMatch[1].toLowerCase())
      ? stateMatch[1]
      : null;

  const profile = rawToProfile(
    {
      countryOfOrigin: origin,
      arrivalDate: parseArrival(text),
      hasSSN,
      hasITIN,
      hasPassport,
      employmentStatus,
      occupation,
      monthlyIncomeUsd: income,
      hasUSBankAccount: hasBank,
      hasUSCreditHistory: hasCredit,
      hasCreditCard: hasCard,
      sendsMoneyHome: sendsMoney,
      remittanceCountry: sendsMoney ? destination : null,
      remittanceMonthlyUsd: remittance,
      stateOrCity,
      goals: [...new Set(goals)],
    },
    base,
  );

  return ExtractionResultSchema.parse({
    profile,
    facts: factsFromProfile(profile, profile.preferredLanguage),
    unknowns: materialUnknowns(profile),
  });
}

const titleCase = (s: string) =>
  s.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\s+/g, " ");

/* ------------------------------------------------------------------ *
 * Public entry point
 * ------------------------------------------------------------------ */

const SYSTEM = `You extract structured financial-situation data for a financial guidance app used by newcomers to the United States.

Rules:
- Extract ONLY what the person actually said or clearly implied. Never guess a value to fill a field; use null when unknown.
- "I don't have X yet" means false, not null. Silence about X means null.
- Convert durations to an ISO arrival date (first of that month). Convert yearly salary to monthly.
- Distinguish money EARNED from money SENT to family — they are different fields.
- Never record, infer, or echo an SSN, ITIN, account number, card number, or any other sensitive identifier. Record only whether the person HAS one.
- Do not make immigration or legal determinations. You are only recording what they told you.
- goals should be short user-facing phrases in the user's own language, at most 4.`;

export async function extractProfile(
  input: string,
  base: FinancialProfile,
  locale: Locale,
): Promise<{ result: ExtractionResult; engine: "featherless" | "local" }> {
  const seed = base ?? emptyProfile(locale);
  if (featherlessEnabled()) {
    try {
      const raw = await structured<RawExtraction>({
        system: SYSTEM,
        prompt: `Today's date is ${new Date().toISOString().slice(0, 10)}.
The person is writing in ${locale}.

Their description:
"""
${input.slice(0, 4000)}
"""`,
        jsonSchema: EXTRACTION_JSON_SCHEMA as unknown as Record<string, unknown>,
        parse: (v) => v as RawExtraction,
        maxTokens: 1600,
        // Onboarding must never be held hostage by a cold or overloaded model.
        // A deterministic local extractor is already available immediately.
        timeoutMs: 12_000,
        maxRetries: 0,
      });
      const profile = FinancialProfileSchema.parse({
        ...rawToProfile(raw, seed),
        preferredLanguage: locale,
      });
      return {
        result: ExtractionResultSchema.parse({
          profile,
          facts: factsFromProfile(profile, locale),
          unknowns: materialUnknowns(profile),
        }),
        engine: "featherless",
      };
    } catch (err) {
      if (!(err instanceof LLMUnavailable)) console.warn("[extract] falling back to local:", err);
    }
  }
  const result = extractLocally(input, { ...seed, preferredLanguage: locale });
  return { result, engine: "local" };
}
