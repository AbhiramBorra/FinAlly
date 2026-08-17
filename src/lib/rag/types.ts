import type { FinancialProfile, Locale } from "@/lib/types";
import type { FinancialSourceDefinition, FinancialTopic } from "./sources";

/**
 * A retrievable unit. Chunks are smaller than pages so a citation points at the
 * paragraph that actually supports the claim, not at a whole landing page.
 *
 * `body` is an EDITORIAL SUMMARY authored for this app from the linked official
 * page — never a verbatim quote. Everything downstream must present it as such.
 */
export interface CorpusChunk {
  id: string;
  sourceId: string;
  heading: string;
  body: string;
  topics: FinancialTopic[];
  /** Concept keys this chunk can support (see concepts.ts). */
  concepts: string[];
}

export type FreshnessState =
  /** Checked within its refresh interval. */
  | "fresh"
  /** Past its refresh interval — still served, but downranked and labelled. */
  | "due"
  /** Far past its interval, or the last check failed. Heavily downranked. */
  | "stale"
  /** Never checked from this deployment. */
  | "unchecked"
  /** Publisher blocks automated checks; cannot be machine-verified. */
  | "unverifiable";

export interface Freshness {
  state: FreshnessState;
  /** Hours since the last successful check, or null if never checked. */
  ageHours: number | null;
  /** Hours until the next check is due; negative when overdue. */
  dueInHours: number | null;
  lastCheckedAt: string | null;
  /** Set when the last check found the page content had changed. */
  driftDetected: boolean;
  /** Human-readable, already localisation-safe (short and factual). */
  label: string;
}

export interface RetrievalSignals {
  /** BM25 over the English corpus. Near-zero for non-English queries. */
  lexical: number;
  /** Cross-lingual concept/topic match. Carries non-English queries. */
  semantic: number;
  /** Boost from the user's current financial state. */
  personal: number;
  /** Multiplier from source freshness. */
  freshness: number;
  /** Reciprocal-rank-fusion score before reranking. */
  fused: number;
}

export interface RetrievedChunk {
  chunk: CorpusChunk;
  source: FinancialSourceDefinition;
  freshness: Freshness;
  /** Final score after fusion and reranking. */
  score: number;
  signals: RetrievalSignals;
  /** The most query-relevant sentences from the chunk body. */
  snippet: string;
  /** Which retrievers contributed. Surfaced in the reasoning trace. */
  matchedBy: Array<"lexical" | "semantic">;
}

export interface RetrievalQuery {
  text: string;
  /** The language the user is asking in — drives the cross-lingual channel. */
  locale?: Locale;
  /** Explicit topic filter, if the caller already knows the area. */
  topics?: FinancialTopic[];
  /** Personalises ranking toward the user's current gaps. */
  profile?: FinancialProfile | null;
  limit?: number;
  /** Set false to skip personalisation (e.g. glossary lookups). */
  personalise?: boolean;
}

export interface RetrievalDiagnostics {
  query: string;
  locale: Locale;
  /** Concepts the query resolved to, across languages. */
  matchedConcepts: string[];
  /** Topics inferred from the query and profile. */
  inferredTopics: FinancialTopic[];
  lexicalCandidates: number;
  semanticCandidates: number;
  returned: number;
  /** True when nothing cleared the relevance floor. */
  belowFloor: boolean;
  tookMs: number;
}

export interface RetrievalResult {
  results: RetrievedChunk[];
  diagnostics: RetrievalDiagnostics;
}
