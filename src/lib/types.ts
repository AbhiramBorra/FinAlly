import { z } from "zod";

/* ------------------------------------------------------------------ *
 * Languages
 * ------------------------------------------------------------------ */

/**
 * The ten most-spoken languages in the world by total speakers.
 * `ar` and `ur` are right-to-left; see LOCALE_META in lib/i18n/locales.ts.
 */
export const LOCALES = [
  "en", // English
  "zh", // Mandarin Chinese
  "hi", // Hindi
  "es", // Spanish
  "ar", // Modern Standard Arabic
  "fr", // French
  "bn", // Bengali
  "pt", // Portuguese
  "ru", // Russian
  "ur", // Urdu
] as const;

export type Locale = (typeof LOCALES)[number];
export const isLocale = (v: unknown): v is Locale =>
  typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/**
 * Copy that exists in English for certain, and in other languages where we
 * have a reviewed translation.
 *
 * Declaring English as the only required key is what makes adding a language a
 * non-breaking change: a new locale never fails the build, it just falls back
 * until its strings land. Resolve with `pick()` — never index directly.
 */
export type Localized<T = string> = { en: T } & Partial<Record<Locale, T>>;

/** Resolve localized copy, falling back to English. */
export const pick = <T>(value: Localized<T>, locale: Locale): T => value[locale] ?? value.en;

/** True when this locale has its own reviewed copy for a given entry. */
export const hasTranslation = <T>(value: Localized<T>, locale: Locale): boolean =>
  locale === "en" || value[locale] !== undefined;

/* ------------------------------------------------------------------ *
 * Financial state — the living profile at the centre of the product
 * ------------------------------------------------------------------ */

export const IdentificationSchema = z.object({
  hasSSN: z.boolean().nullable().default(null),
  hasITIN: z.boolean().nullable().default(null),
  hasPassport: z.boolean().nullable().default(null),
  /** Free-text label only, e.g. "student visa", "work authorization". Never a document number. */
  workAuthorizationNote: z.string().nullable().default(null),
});

export const EmploymentSchema = z.object({
  status: z
    .enum(["employed", "self_employed", "student", "seeking", "not_working", "unknown"])
    .default("unknown"),
  occupation: z.string().nullable().default(null),
  monthlyIncomeUsd: z.number().nonnegative().nullable().default(null),
  hasDirectDeposit: z.boolean().nullable().default(null),
});

export const BankingSchema = z.object({
  hasUSBankAccount: z.boolean().nullable().default(null),
  accountTypes: z.array(z.enum(["checking", "savings", "prepaid", "none"])).default([]),
  usesCheckCashing: z.boolean().nullable().default(null),
});

export const CreditSchema = z.object({
  hasUSCreditHistory: z.boolean().nullable().default(null),
  hasCreditCard: z.boolean().nullable().default(null),
  hasSecuredCard: z.boolean().nullable().default(null),
  knowsCreditBasics: z.boolean().nullable().default(null),
});

export const RemittanceSchema = z.object({
  sendsMoneyHome: z.boolean().nullable().default(null),
  destinationCountry: z.string().nullable().default(null),
  monthlyAmountUsd: z.number().nonnegative().nullable().default(null),
  currentProvider: z.string().nullable().default(null),
});

export const HousingSchema = z.object({
  stateOrCity: z.string().nullable().default(null),
  monthlyRentUsd: z.number().nonnegative().nullable().default(null),
});

/**
 * Every leaf already has a default, so an empty object is a valid section.
 * The cast is needed because zod types `.default()` against the fully-resolved
 * output shape, which it cannot infer through a generic here.
 */
const section = <T extends z.ZodObject<z.ZodRawShape>>(schema: T) =>
  schema.default((() => schema.parse({})) as never) as z.ZodDefault<T>;

export const FinancialProfileSchema = z.object({
  countryOfOrigin: z.string().nullable().default(null),
  /** ISO date (YYYY-MM-DD) or null. */
  arrivalDate: z.string().nullable().default(null),
  preferredLanguage: z.enum(LOCALES).default("en"),
  identification: section(IdentificationSchema),
  employment: section(EmploymentSchema),
  banking: section(BankingSchema),
  credit: section(CreditSchema),
  remittance: section(RemittanceSchema),
  housing: section(HousingSchema),
  goals: z.array(z.string()).default([]),
  /** Free-form notes the agent decided were worth remembering. */
  notes: z.array(z.string()).default([]),
});

export type FinancialProfile = z.infer<typeof FinancialProfileSchema>;
export type Identification = z.infer<typeof IdentificationSchema>;

export const emptyProfile = (locale: Locale = "en"): FinancialProfile =>
  FinancialProfileSchema.parse({ preferredLanguage: locale });

/* ------------------------------------------------------------------ *
 * Extraction result
 * ------------------------------------------------------------------ */

export const ExtractedFactSchema = z.object({
  /** Dot path into the profile, e.g. "identification.hasSSN". */
  path: z.string(),
  label: z.string(),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  display: z.string(),
  emoji: z.string().default("•"),
  confidence: z.number().min(0).max(1).default(0.8),
});
export type ExtractedFact = z.infer<typeof ExtractedFactSchema>;

export const ExtractionResultSchema = z.object({
  profile: FinancialProfileSchema,
  facts: z.array(ExtractedFactSchema),
  /** What the model could not determine and considers material. */
  unknowns: z.array(z.string()).default([]),
});
export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

/* ------------------------------------------------------------------ *
 * Dynamic follow-up questions
 * ------------------------------------------------------------------ */

export const FollowUpQuestionSchema = z.object({
  id: z.string(),
  path: z.string(),
  question: z.string(),
  /** Why the agent needs this to produce a better plan. Shown to the user. */
  rationale: z.string(),
  kind: z.enum(["boolean", "choice", "number", "text"]),
  options: z
    .array(z.object({ value: z.string(), label: z.string() }))
    .default([]),
  unit: z.string().nullable().default(null),
});
export type FollowUpQuestion = z.infer<typeof FollowUpQuestionSchema>;

export const FollowUpPlanSchema = z.object({
  questions: z.array(FollowUpQuestionSchema).max(4),
  /** Questions the agent deliberately skipped, with the reason. Demo gold. */
  skipped: z.array(z.object({ question: z.string(), reason: z.string() })).default([]),
});
export type FollowUpPlan = z.infer<typeof FollowUpPlanSchema>;

/* ------------------------------------------------------------------ *
 * Sources + recommendations
 * ------------------------------------------------------------------ */

export const SourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  publisher: z.string(),
  url: z.string().url(),
  /** True when the excerpt is an editorial summary written for this app. */
  summarised: z.boolean().default(true),
  excerpt: z.string().optional(),
  /**
   * Freshness of the underlying page, so a citation can never look more
   * current than it is. Absent only for sources rendered outside retrieval.
   */
  freshness: z
    .object({
      state: z.enum(["fresh", "due", "stale", "unchecked", "unverifiable"]),
      label: z.string(),
      lastCheckedAt: z.string().nullable(),
      driftDetected: z.boolean().default(false),
    })
    .optional(),
});
export type Source = z.infer<typeof SourceSchema>;

export const RecommendationSchema = z.object({
  id: z.string(),
  title: z.string(),
  priority: z.enum(["high", "medium", "low"]),
  /** Why this matters for *this* user, in their language. */
  why: z.string(),
  /** The concrete next action. */
  action: z.string(),
  category: z.enum([
    "identification",
    "banking",
    "credit",
    "remittance",
    "income",
    "safety",
    "knowledge",
  ]),
  sourceIds: z.array(z.string()).default([]),
  /** Deep-link target inside the app, if any. */
  cta: z
    .object({ kind: z.enum(["remittance", "ask", "update", "none"]), payload: z.string() })
    .default({ kind: "none", payload: "" }),
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

export const PlanSchema = z.object({
  headline: z.string(),
  situation: z.string(),
  recommendations: z.array(RecommendationSchema),
  sources: z.array(SourceSchema).default([]),
  generatedAt: z.string(),
  engine: z.enum(["featherless", "local"]),
});
export type Plan = z.infer<typeof PlanSchema>;

/* ------------------------------------------------------------------ *
 * Guided lessons
 * ------------------------------------------------------------------ */

export const LessonSubsectionSchema = z.object({
  title: z.string().min(1),
  explanation: z.string().min(1),
  example: z.string().nullable().default(null),
  keyPoints: z.array(z.string().min(1)).min(1).max(4),
});

export const LessonSectionSchema = z.object({
  title: z.string().min(1),
  introduction: z.string().min(1),
  subsections: z.array(LessonSubsectionSchema).min(1).max(3),
});

export const LessonQuizQuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).min(3).max(4),
  correctOption: z.number().int().min(0).max(3),
  explanation: z.string().min(1),
});

export const LessonReadingSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  publisher: z.string().min(1),
  url: z.string().url(),
  language: z.enum(LOCALES),
  inSelectedLanguage: z.boolean(),
  note: z.string().nullable().default(null),
});

export const LessonSchema = z.object({
  recommendationId: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  estimatedMinutes: z.number().int().min(3).max(30),
  objectives: z.array(z.string().min(1)).min(2).max(5),
  sections: z.array(LessonSectionSchema).min(2).max(5),
  quiz: z.array(LessonQuizQuestionSchema).min(2).max(5),
  readings: z.array(LessonReadingSchema).min(1).max(8),
  locale: z.enum(LOCALES),
  languageFallback: z.boolean(),
  engine: z.enum(["featherless", "local"]),
  generatedAt: z.string(),
});

export type Lesson = z.infer<typeof LessonSchema>;
export type LessonSection = z.infer<typeof LessonSectionSchema>;
export type LessonQuizQuestion = z.infer<typeof LessonQuizQuestionSchema>;
export type LessonReading = z.infer<typeof LessonReadingSchema>;

/* ------------------------------------------------------------------ *
 * Life events
 * ------------------------------------------------------------------ */

export const LifeEventSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  description: z.string(),
  detectedChanges: z.array(
    z.object({ path: z.string(), label: z.string(), from: z.string(), to: z.string() }),
  ),
  implications: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  detectedAt: z.string(),
});
export type LifeEvent = z.infer<typeof LifeEventSchema>;

/* ------------------------------------------------------------------ *
 * Remittance
 * ------------------------------------------------------------------ */

export const RemittanceConstraintsSchema = z.object({
  amountUsd: z.number().positive(),
  destinationCountry: z.string(),
  destinationCurrency: z.string(),
  maxFeeUsd: z.number().positive().nullable().default(null),
  maxDeliveryDays: z.number().nonnegative().nullable().default(null),
  minRecipientAmount: z.number().positive().nullable().default(null),
  payoutMethod: z.enum(["bank_deposit", "cash_pickup", "mobile_wallet", "any"]).default("any"),
  note: z.string().nullable().default(null),
});
export type RemittanceConstraints = z.infer<typeof RemittanceConstraintsSchema>;

export type RemittanceQuote = {
  providerId: string;
  providerName: string;
  dataSource: "demo" | "live";
  feeUsd: number;
  /** Tax is null when the source does not itemize it. Null never means zero. */
  taxAmountUsd: number | null;
  feeDisclosure: string;
  collectedAt: string | null;
  /** Provider's own FX rate (destination currency per USD). */
  fxRate: number;
  /** Percentage below mid-market, e.g. 0.4 means 0.4% worse. */
  fxMarkupPct: number;
  recipientAmount: number;
  deliveryHours: number;
  deliveryLabel: string;
  payoutMethods: Array<"bank_deposit" | "cash_pickup" | "mobile_wallet">;
  /** Total cost vs. sending at mid-market with no fee. */
  totalCostUsd: number;
  meetsConstraints: boolean;
  constraintFailures: string[];
};

export type RemittanceComparison = {
  constraints: RemittanceConstraints;
  midMarketRate: number;
  rateSource: { kind: "live" | "snapshot"; label: string; asOf: string };
  quotes: RemittanceQuote[];
  best: RemittanceQuote | null;
  cheapestFee: RemittanceQuote | null;
  fastest: RemittanceQuote | null;
  /** Extra money the best option delivers vs. the lowest-advertised-fee option. */
  deltaVsCheapestFee: number;
};

/* ------------------------------------------------------------------ *
 * Readiness + journey
 * ------------------------------------------------------------------ */

export type ReadinessDimension = {
  key: "banking" | "credit" | "knowledge" | "remittance" | "identification";
  label: string;
  score: number;
  reasons: string[];
  nextLever: string | null;
};

export type JourneyStage = {
  key: string;
  label: string;
  status: "complete" | "current" | "upcoming";
  detail: string;
};

/* ------------------------------------------------------------------ *
 * Agent transcript (for the "show your work" panel)
 * ------------------------------------------------------------------ */

export type AgentStep = {
  kind: "thought" | "tool_call" | "tool_result" | "answer";
  label: string;
  detail?: string;
  ms?: number;
};

export type AgentReply = {
  text: string;
  sources: Source[];
  steps: AgentStep[];
  engine: "featherless" | "local";
  profileUpdated: boolean;
  events: LifeEvent[];
};
