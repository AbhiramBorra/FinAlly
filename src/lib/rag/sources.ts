/**
 * Approved source registry.
 *
 * This is the allowlist. Retrieval can only ever surface content that traces
 * back to an entry here, and the agent may only cite a `sourceId` that exists
 * in this file. Adding a source is a deliberate, reviewable act.
 *
 * SCOPE DISCIPLINE
 * ----------------
 * Deliberately small (~17 pages) and chosen for the newcomer journey rather
 * than for coverage. A large corpus of loosely-relevant pages makes retrieval
 * worse, not better, and makes every citation harder to stand behind.
 *
 * USCIS is included only where the content bears directly on financial or
 * document context (what an employer may accept for I-9 identity verification).
 * Landing is not, and must not become, an immigration-advice system: nothing
 * here may be used to assert eligibility, status, or entitlement.
 *
 * VERIFICATION
 * ------------
 * Every URL below was fetched and confirmed to be the expected official page
 * before being added. `verification` records that outcome, and the freshness
 * layer re-checks each one on its own cadence thereafter.
 *
 * Where a publisher refuses automated requests, the entry is marked "blocked"
 * and surfaced to the user as `unverifiable` — we would rather say "we cannot
 * confirm this is current" than report a check that never ran. Nothing is
 * marked verified that was not actually verified.
 */

export type FinancialTopic =
  | "banking"
  | "identification"
  | "ssn"
  | "itin"
  | "credit"
  | "credit-report"
  | "secured-credit"
  | "remittance"
  | "fraud"
  | "consumer-protection"
  | "fees"
  | "direct-deposit";

export const FINANCIAL_TOPICS: FinancialTopic[] = [
  "banking",
  "identification",
  "ssn",
  "itin",
  "credit",
  "credit-report",
  "secured-credit",
  "remittance",
  "fraud",
  "consumer-protection",
  "fees",
  "direct-deposit",
];

export type Publisher = "CFPB" | "IRS" | "SSA" | "FDIC" | "NCUA" | "USCIS";

/**
 * How confident we can be that the URL is live.
 * "blocked" is retained for publishers that refuse automated requests — the
 * freshness layer treats those as `unverifiable` rather than reporting a
 * check that never happened.
 */
export type VerificationState = "reachable" | "blocked";

export interface FinancialSourceDefinition {
  id: string;
  publisher: Publisher;
  title: string;
  url: string;
  topics: FinancialTopic[];
  jurisdiction: "US";
  trustTier: "primary";
  /** How often this page should be re-checked for drift. */
  refreshIntervalHours: number;
  /** Outcome of the last human-run verification, recorded at authoring time. */
  verification: VerificationState;
  /** ISO date the URL was last confirmed by a person or by the build check. */
  verifiedAt: string;
  /** Why this page is in the registry at all — reviewed when pruning. */
  rationale: string;
}

/**
 * Refresh cadences reflect how fast the underlying guidance actually moves.
 * Statutory consumer-protection explainers change slowly; tax identification
 * pages change around filing seasons and rule updates; fraud guidance changes
 * as scam patterns shift.
 */
const DAY = 24;
const WEEK = 24 * 7;

export const FINANCIAL_SOURCES: FinancialSourceDefinition[] = [
  /* ------------------------------- CFPB ------------------------------- */
  {
    id: "cfpb-bank-accounts",
    publisher: "CFPB",
    title: "Bank accounts and services",
    url: "https://www.consumerfinance.gov/consumer-tools/bank-accounts/",
    topics: ["banking", "fees", "identification"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "The single highest-value page for someone with no U.S. account yet.",
  },
  {
    id: "cfpb-credit-reports",
    publisher: "CFPB",
    title: "Credit reports and scores",
    url: "https://www.consumerfinance.gov/consumer-tools/credit-reports-and-scores/",
    topics: ["credit", "credit-report", "consumer-protection"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Newcomers start with no credit file; this explains what that means.",
  },
  {
    id: "cfpb-credit-cards",
    publisher: "CFPB",
    title: "Credit cards",
    url: "https://www.consumerfinance.gov/consumer-tools/credit-cards/",
    topics: ["credit", "secured-credit", "fees"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Secured cards and APR are the two things people ask about first.",
  },
  {
    id: "cfpb-money-transfers",
    publisher: "CFPB",
    title: "Money transfers",
    url: "https://www.consumerfinance.gov/consumer-tools/money-transfers/",
    topics: ["remittance", "fees", "consumer-protection"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Disclosure rights are the legal basis of the remittance optimizer.",
  },
  {
    id: "cfpb-sending-money",
    publisher: "CFPB",
    title: "Problems sending money to another country?",
    url: "https://www.consumerfinance.gov/consumer-tools/sending-money/",
    topics: ["remittance", "consumer-protection"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Cancellation and error-resolution rights when a transfer goes wrong.",
  },
  {
    id: "cfpb-fraud",
    publisher: "CFPB",
    title: "Fraud and scams",
    url: "https://www.consumerfinance.gov/consumer-tools/fraud/",
    topics: ["fraud", "consumer-protection"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 3 * DAY,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Newcomers are disproportionately targeted; scam patterns move fast.",
  },
  {
    id: "cfpb-prepaid-cards",
    publisher: "CFPB",
    title: "Prepaid cards and other prepaid accounts",
    url: "https://www.consumerfinance.gov/consumer-tools/prepaid-cards/",
    topics: ["banking", "fees", "consumer-protection"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Often the first product offered to someone without a bank account.",
  },
  {
    id: "cfpb-debt-collection",
    publisher: "CFPB",
    title: "Debt collection",
    url: "https://www.consumerfinance.gov/consumer-tools/debt-collection/",
    topics: ["consumer-protection", "credit", "fraud"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Collection-impersonation scams specifically target recent arrivals.",
  },
  {
    id: "cfpb-ask",
    publisher: "CFPB",
    title: "Ask CFPB",
    url: "https://www.consumerfinance.gov/ask-cfpb/",
    topics: ["direct-deposit", "fees", "banking", "consumer-protection"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Plain-language glossary for ACH, direct deposit, overdraft, APY.",
  },

  /* -------------------------------- IRS ------------------------------- */
  {
    id: "irs-itin",
    publisher: "IRS",
    title: "Individual taxpayer identification number (ITIN)",
    url: "https://www.irs.gov/individuals/individual-taxpayer-identification-number",
    topics: ["itin", "identification"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "The authoritative definition of an ITIN and who it is for.",
  },
  {
    id: "irs-international-taxpayers",
    publisher: "IRS",
    title: "International taxpayers",
    url: "https://www.irs.gov/individuals/international-taxpayers",
    topics: ["itin", "identification"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Entry point for people newly inside the U.S. tax system.",
  },

  /* -------------------------------- SSA ------------------------------- */
  {
    id: "ssa-number-card",
    publisher: "SSA",
    title: "Social Security number and card",
    url: "https://www.ssa.gov/number-card/",
    topics: ["ssn", "identification"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale:
      "The authoritative SSN page. ssa.gov rejects some automated clients but is reachable from the verification job, so freshness is tracked normally.",
  },

  /* -------------------------------- FDIC ------------------------------ */
  {
    id: "fdic-deposit-insurance",
    publisher: "FDIC",
    title: "Deposit insurance",
    url: "https://www.fdic.gov/resources/deposit-insurance/",
    topics: ["banking", "consumer-protection"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Answers 'is my money safe here?', which is a first-week question.",
  },
  {
    id: "fdic-consumer-resources",
    publisher: "FDIC",
    title: "Consumer Resource Center",
    url: "https://www.fdic.gov/consumer-resource-center",
    topics: ["banking", "consumer-protection", "fees"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Hub for account-opening and banking-rights guidance.",
  },

  /* -------------------------------- NCUA ------------------------------ */
  {
    id: "ncua-mycreditunion",
    publisher: "NCUA",
    title: "MyCreditUnion.gov",
    url: "https://www.mycreditunion.gov/",
    topics: ["banking", "fees", "credit"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Credit unions are frequently the most accessible option for newcomers.",
  },
  {
    id: "ncua-about-credit-unions",
    publisher: "NCUA",
    title: "What is a Credit Union?",
    url: "https://www.mycreditunion.gov/about-credit-unions",
    topics: ["banking", "consumer-protection"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 4 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale: "Explains membership eligibility, which is the usual point of confusion.",
  },

  /* -------------------------------- USCIS ----------------------------- */
  {
    id: "uscis-i9-central",
    publisher: "USCIS",
    title: "I-9 Central",
    url: "https://www.uscis.gov/i-9-central",
    topics: ["identification"],
    jurisdiction: "US",
    trustTier: "primary",
    refreshIntervalHours: 2 * WEEK,
    verification: "reachable",
    verifiedAt: "2026-08-11",
    rationale:
      "Included ONLY for the employment-verification document lists, which people confuse with bank identification requirements. Never used to assert immigration status or eligibility.",
  },
];

export const sourceById = (id: string): FinancialSourceDefinition | null =>
  FINANCIAL_SOURCES.find((s) => s.id === id) ?? null;

export const sourcesByTopic = (topic: FinancialTopic): FinancialSourceDefinition[] =>
  FINANCIAL_SOURCES.filter((s) => s.topics.includes(topic));

export const isApprovedSource = (id: string): boolean => FINANCIAL_SOURCES.some((s) => s.id === id);

/** Publishers whose content must never be used for eligibility claims. */
export const ADVISORY_RESTRICTED: Publisher[] = ["USCIS"];
