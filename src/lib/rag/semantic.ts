import type { FinancialProfile, Locale } from "@/lib/types";
import { CORPUS } from "./corpus";
import { matchConcepts } from "./concepts";
import type { FinancialTopic } from "./sources";
import type { CorpusChunk } from "./types";

/**
 * Semantic retrieval, via a multilingual concept graph.
 *
 * WHY NOT EMBEDDINGS
 * ------------------
 * A dense retriever would need an embedding endpoint, which would make
 * retrieval fail whenever the network or the key is unavailable — precisely
 * when a demo is most likely to be judged. It would also embed a 27-chunk
 * corpus, where the recall ceiling is already reachable without it.
 *
 * What actually breaks retrieval here is not synonymy, it is *language*: BM25
 * over English text scores a Bengali query at zero. So the second channel
 * resolves queries to concepts through per-language aliases, concepts to
 * topics, and topics to chunks. It is orthogonal to lexical overlap, it works
 * offline, and it is the channel that carries nine of our ten languages.
 *
 * The interface is deliberately the same shape a dense retriever would have,
 * so swapping in embeddings later is a change to this file alone.
 */

export interface SemanticHit {
  chunk: CorpusChunk;
  score: number;
  /** Which concepts caused this chunk to surface — shown in the trace. */
  viaConcepts: string[];
  viaTopics: FinancialTopic[];
}

/**
 * Topics that matter for someone in this financial state.
 * Personalisation is a retrieval signal, not just a ranking one: what a person
 * needs to read is a function of where they actually are.
 */
export function profileTopics(profile: FinancialProfile | null | undefined): FinancialTopic[] {
  if (!profile) return [];
  const topics: FinancialTopic[] = [];

  if (profile.banking.hasUSBankAccount !== true) topics.push("banking", "identification");
  if (profile.identification.hasSSN !== true && profile.identification.hasITIN !== true)
    topics.push("identification", "itin", "ssn");
  if (profile.identification.hasSSN === true) topics.push("ssn");
  if (profile.credit.hasUSCreditHistory === false) topics.push("credit", "secured-credit");
  if (profile.credit.hasCreditCard === true) topics.push("credit", "credit-report");
  if (profile.remittance.sendsMoneyHome === true) topics.push("remittance", "fees");
  if (profile.employment.status === "employed" && profile.employment.hasDirectDeposit !== true)
    topics.push("direct-deposit");
  if (profile.banking.hasUSBankAccount === true) topics.push("fees", "consumer-protection");

  return [...new Set(topics)];
}

export interface SemanticSearchOptions {
  locale?: Locale;
  /** Explicit topic filter from the caller. */
  topics?: FinancialTopic[];
  limit?: number;
}

export function semanticSearch(
  query: string,
  options: SemanticSearchOptions = {},
): { hits: SemanticHit[]; matchedConcepts: string[]; inferredTopics: FinancialTopic[] } {
  const { locale, topics: explicitTopics = [], limit = 12 } = options;

  const concepts = matchConcepts(query, locale);
  const conceptKeys = concepts.map((c) => c.key);

  const topicWeights = new Map<FinancialTopic, number>();
  // Concepts matched from the query itself are the strongest signal.
  concepts.forEach((c, i) => {
    const rankWeight = 1 / (1 + i);
    for (const t of c.topics) topicWeights.set(t, (topicWeights.get(t) ?? 0) + rankWeight);
  });
  // An explicit topic filter is authoritative when the caller supplies one.
  for (const t of explicitTopics) topicWeights.set(t, (topicWeights.get(t) ?? 0) + 1.25);

  const inferredTopics = [...topicWeights.keys()];
  if (conceptKeys.length === 0 && explicitTopics.length === 0)
    return { hits: [], matchedConcepts: [], inferredTopics: [] };

  const hits: SemanticHit[] = [];
  for (const chunk of CORPUS) {
    let score = 0;
    const viaConcepts: string[] = [];
    const viaTopics: FinancialTopic[] = [];

    // A chunk that names the concept outright is a much better match than one
    // that merely shares a topic with it.
    for (const key of conceptKeys) {
      if (chunk.concepts.includes(key)) {
        const rank = conceptKeys.indexOf(key);
        score += 2.5 / (1 + rank);
        viaConcepts.push(key);
      }
    }
    for (const [topic, weight] of topicWeights) {
      if (chunk.topics.includes(topic)) {
        score += weight;
        viaTopics.push(topic);
      }
    }

    if (score > 0) hits.push({ chunk, score, viaConcepts, viaTopics });
  }

  return {
    hits: hits.sort((a, b) => b.score - a.score).slice(0, limit),
    matchedConcepts: conceptKeys,
    inferredTopics,
  };
}
